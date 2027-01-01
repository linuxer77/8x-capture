//! A team's products, divided into areas such as Frontend and Backend.

use axum::{
    Json,
    extract::{Path, State},
    http::{StatusCode, header},
    response::{IntoResponse, Response},
};
use serde::{Deserialize, Serialize};
use sqlx::{PgConnection, PgPool};
use utoipa::ToSchema;
use utoipa_axum::{router::OpenApiRouter, routes};
use uuid::Uuid;

use crate::{
    AppState, access,
    auth::CurrentUser,
    error::{ApiError, ApiJson, ErrorBody},
};

const MOST_PROJECTS: i64 = 100;
const MOST_AREAS: usize = 12;

pub fn router() -> OpenApiRouter<AppState> {
    OpenApiRouter::new().routes(routes!(list_projects, create_project)).routes(routes!(
        read_project,
        change_project,
        delete_project
    ))
}

#[derive(Serialize, ToSchema, sqlx::FromRow)]
pub struct ProjectSummary {
    /// Its name in an address.
    pub slug: String,
    pub name: String,
    pub workspace_id: Uuid,
    pub workspace_name: String,
    pub open_issues: i64,
    pub people: i64,
    pub areas: Vec<String>,
}

#[derive(Serialize, ToSchema, sqlx::FromRow)]
pub struct Area {
    pub id: Uuid,
    pub name: String,
}

#[derive(Serialize, ToSchema, sqlx::FromRow)]
pub struct Person {
    pub id: Uuid,
    pub name: String,
    /// The person asking.
    pub you: bool,
    /// Can change the project: whoever made it, or owns the workspace.
    pub manages: bool,
}

#[derive(Serialize, ToSchema)]
pub struct Project {
    pub slug: String,
    pub name: String,
    pub workspace_id: Uuid,
    pub workspace_name: String,
    /// Open to the whole workspace, and not only to chosen people.
    pub everyone: bool,
    pub areas: Vec<Area>,
    /// Everyone who can open it.
    pub people: Vec<Person>,
}

#[derive(Deserialize, ToSchema)]
pub struct NewProject {
    pub workspace_id: Uuid,
    pub name: String,
    pub areas: Vec<String>,
    pub everyone: bool,
    /// When it isn't for everyone. The rest of the workspace can't see it.
    #[serde(default)]
    pub people: Vec<Uuid>,
}

#[derive(Deserialize, ToSchema)]
pub struct AreaInput {
    /// Missing for a new one. One that's left out is removed, and its issues stay without an area.
    pub id: Option<Uuid>,
    pub name: String,
}

#[derive(Deserialize, ToSchema)]
pub struct ProjectChange {
    pub name: String,
    pub areas: Vec<AreaInput>,
    pub everyone: bool,
    #[serde(default)]
    pub people: Vec<Uuid>,
}

fn fresh(body: impl Serialize) -> Response {
    ([(header::CACHE_CONTROL, "no-store")], Json(body)).into_response()
}

fn tidy(text: &str, most: usize) -> Option<String> {
    let text = text.split_whitespace().collect::<Vec<_>>().join(" ");
    let fits = !text.is_empty() && text.chars().count() <= most;
    (fits && !text.chars().any(char::is_control)).then_some(text)
}

fn valid_name(name: &str) -> Result<String, ApiError> {
    tidy(name, 60).ok_or(ApiError::Invalid {
        field: "name",
        code: "name_invalid",
        message: "Use between 1 and 60 characters.",
    })
}

fn valid_areas<'a>(names: impl Iterator<Item = &'a str>) -> Result<Vec<String>, ApiError> {
    let wrong = |message| ApiError::Invalid { field: "areas", code: "areas_invalid", message };
    let names: Option<Vec<_>> = names.map(|name| tidy(name, 30)).collect();
    let names = names.ok_or(wrong("Give every area a name of up to 30 characters."))?;
    if names.is_empty() || names.len() > MOST_AREAS {
        return Err(wrong("Use between 1 and 12 areas."));
    }
    let mut seen: Vec<_> = names.iter().map(|name| name.to_lowercase()).collect();
    seen.sort();
    seen.dedup();
    if seen.len() < names.len() {
        return Err(wrong("Two areas have the same name."));
    }
    Ok(names)
}

/// "8x product A" becomes "8x-product-a-k3v9".
fn new_slug(name: &str) -> Result<String, ApiError> {
    const LETTERS: &[u8; 32] = b"abcdefghijkmnpqrstuvwxyz23456789";
    let mut bytes = [0; 5];
    getrandom::fill(&mut bytes).map_err(|error| ApiError::Internal(error.to_string()))?;
    let end: String = bytes.iter().map(|byte| LETTERS[usize::from(byte % 32)] as char).collect();
    let plain: String = name
        .to_lowercase()
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() { c } else { ' ' })
        .collect();
    let mut words = plain.split_whitespace().collect::<Vec<_>>().join("-");
    words.truncate(40);
    let words = words.trim_end_matches('-');
    Ok(format!("{}-{end}", if words.is_empty() { "project" } else { words }))
}

async fn set_people(
    change: &mut PgConnection,
    project: Uuid,
    people: &[Uuid],
) -> Result<(), sqlx::Error> {
    sqlx::query("DELETE FROM project_people WHERE project_id = $1")
        .bind(project)
        .execute(&mut *change)
        .await?;
    // Only people who are in the workspace.
    sqlx::query(
        "INSERT INTO project_people (project_id, user_id)
         SELECT p.id, m.user_id FROM projects p
         JOIN workspace_members m ON m.workspace_id = p.workspace_id
         WHERE p.id = $1 AND m.user_id = ANY($2)",
    )
    .bind(project)
    .bind(people)
    .execute(&mut *change)
    .await?;
    Ok(())
}

async fn add_area(
    change: &mut PgConnection,
    project: Uuid,
    name: &str,
    position: usize,
) -> Result<(), sqlx::Error> {
    sqlx::query("INSERT INTO areas (id, project_id, name, position) VALUES ($1, $2, $3, $4)")
        .bind(Uuid::now_v7())
        .bind(project)
        .bind(name)
        .bind(position as i32)
        .execute(change)
        .await?;
    Ok(())
}

async fn load(db: &PgPool, id: Uuid, user: Uuid) -> Result<Project, ApiError> {
    let (slug, name, workspace_id, workspace_name, everyone) = sqlx::query_as(
        "SELECT p.slug, p.name, w.id, w.name, p.everyone
         FROM projects p JOIN workspaces w ON w.id = p.workspace_id WHERE p.id = $1",
    )
    .bind(id)
    .fetch_optional(db)
    .await?
    .ok_or(ApiError::NotFound)?;
    let areas =
        sqlx::query_as("SELECT id, name FROM areas WHERE project_id = $1 ORDER BY position")
            .bind(id)
            .fetch_all(db)
            .await?;
    let people = access::people_in(db, id, user).await?;
    Ok(Project { slug, name, workspace_id, workspace_name, everyone, areas, people })
}

/// The projects someone is in.
#[utoipa::path(
    get,
    path = "/v1/projects",
    responses((status = 200, body = Vec<ProjectSummary>), (status = 401, body = ErrorBody))
)]
pub async fn list_projects(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
) -> Result<Response, ApiError> {
    Ok(fresh(access::projects_for(&state.db, user).await?))
}

/// Create a project in a workspace you're in.
#[utoipa::path(
    post,
    path = "/v1/projects",
    request_body = NewProject,
    responses(
        (status = 201, body = Project),
        (status = 401, body = ErrorBody),
        (status = 404, body = ErrorBody),
        (status = 422, body = ErrorBody),
    )
)]
pub async fn create_project(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    ApiJson(input): ApiJson<NewProject>,
) -> Result<Response, ApiError> {
    let name = valid_name(&input.name)?;
    let areas = valid_areas(input.areas.iter().map(String::as_str))?;
    if !access::is_member(&state.db, input.workspace_id, user).await? {
        return Err(ApiError::NotFound);
    }
    let count: i64 = sqlx::query_scalar("SELECT count(*) FROM projects WHERE workspace_id = $1")
        .bind(input.workspace_id)
        .fetch_one(&state.db)
        .await?;
    if count >= MOST_PROJECTS {
        return Err(ApiError::Invalid {
            field: "name",
            code: "project_limit",
            message: "There can be up to 100 projects here.",
        });
    }
    let id = Uuid::now_v7();
    let mut change = state.db.begin().await?;
    sqlx::query(
        "INSERT INTO projects (id, workspace_id, slug, name, created_by, everyone)
         VALUES ($1, $2, $3, $4, $5, $6)",
    )
    .bind(id)
    .bind(input.workspace_id)
    .bind(new_slug(&name)?)
    .bind(&name)
    .bind(user)
    .bind(input.everyone)
    .execute(&mut *change)
    .await?;
    for (position, area) in areas.iter().enumerate() {
        add_area(&mut change, id, area, position).await?;
    }
    set_people(&mut change, id, &input.people).await?;
    change.commit().await?;
    Ok((StatusCode::CREATED, Json(load(&state.db, id, user).await?)).into_response())
}

/// A project, its areas and its people.
#[utoipa::path(
    get,
    path = "/v1/projects/{slug}",
    params(("slug" = String, Path)),
    responses(
        (status = 200, body = Project),
        (status = 401, body = ErrorBody),
        (status = 404, body = ErrorBody),
    )
)]
pub async fn read_project(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Path(slug): Path<String>,
) -> Result<Response, ApiError> {
    let project = access::project(&state.db, &slug, user).await?;
    Ok(fresh(load(&state.db, project.id, user).await?))
}

/// Change a project's name, areas and people.
#[utoipa::path(
    put,
    path = "/v1/projects/{slug}",
    params(("slug" = String, Path)),
    request_body = ProjectChange,
    responses(
        (status = 200, body = Project),
        (status = 401, body = ErrorBody),
        (status = 404, body = ErrorBody),
        (status = 422, body = ErrorBody),
    )
)]
pub async fn change_project(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Path(slug): Path<String>,
    ApiJson(input): ApiJson<ProjectChange>,
) -> Result<Json<Project>, ApiError> {
    let id = access::managed_project(&state.db, &slug, user).await?;
    let name = valid_name(&input.name)?;
    let names = valid_areas(input.areas.iter().map(|area| area.name.as_str()))?;
    let mut change = state.db.begin().await?;
    sqlx::query("UPDATE projects SET name = $2, everyone = $3 WHERE id = $1")
        .bind(id)
        .bind(name)
        .bind(input.everyone)
        .execute(&mut *change)
        .await?;
    let kept: Vec<Uuid> = input.areas.iter().filter_map(|area| area.id).collect();
    sqlx::query("DELETE FROM areas WHERE project_id = $1 AND id <> ALL($2)")
        .bind(id)
        .bind(&kept)
        .execute(&mut *change)
        .await?;
    for (position, (area, name)) in input.areas.iter().zip(&names).enumerate() {
        let Some(area) = area.id else {
            add_area(&mut change, id, name, position).await?;
            continue;
        };
        sqlx::query("UPDATE areas SET name = $3, position = $4 WHERE id = $1 AND project_id = $2")
            .bind(area)
            .bind(id)
            .bind(name)
            .bind(position as i32)
            .execute(&mut *change)
            .await?;
    }
    set_people(&mut change, id, &input.people).await?;
    change.commit().await?;
    Ok(Json(load(&state.db, id, user).await?))
}

/// Delete a project and its issues. The videos stay with the people who made them.
#[utoipa::path(
    delete,
    path = "/v1/projects/{slug}",
    params(("slug" = String, Path)),
    responses((status = 204), (status = 401, body = ErrorBody), (status = 404, body = ErrorBody))
)]
pub async fn delete_project(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Path(slug): Path<String>,
) -> Result<StatusCode, ApiError> {
    let id = access::managed_project(&state.db, &slug, user).await?;
    sqlx::query("DELETE FROM projects WHERE id = $1").bind(id).execute(&state.db).await?;
    Ok(StatusCode::NO_CONTENT)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn slugs_are_readable_and_never_empty() {
        assert!(new_slug("8x Product A").unwrap().starts_with("8x-product-a-"));
        assert!(new_slug("製品").unwrap().starts_with("project-"));
        assert!(new_slug(&"long ".repeat(30)).unwrap().len() < 50);
    }

    #[test]
    fn areas_need_different_names() {
        assert!(valid_areas(["Frontend", "Backend"].into_iter()).is_ok());
        assert!(valid_areas(["Frontend", " frontend"].into_iter()).is_err());
        assert!(valid_areas([].into_iter()).is_err());
    }
}
