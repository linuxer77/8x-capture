import createClient from "openapi-fetch";
import type { components, paths } from "./api-types";

export type OwnVideo = components["schemas"]["OwnVideo"];
export type SharedVideo = components["schemas"]["SharedVideo"];
export type Bookmark = components["schemas"]["Bookmark"];
export type Notes = components["schemas"]["Notes"];
export type Line = components["schemas"]["Line"];
export type ScreenLine = components["schemas"]["ScreenLine"];
export type Comment = components["schemas"]["Comment"];
export type Comments = components["schemas"]["Comments"];
export type Plan = components["schemas"]["Plan"];
export type Visibility = components["schemas"]["Visibility"];
export type Status = components["schemas"]["Status"];
export type WorkspaceSummary = components["schemas"]["WorkspaceSummary"];
export type Workspace = components["schemas"]["Workspace"];
export type WorkspaceVideo = components["schemas"]["WorkspaceVideo"];
export type AgentKey = components["schemas"]["AgentKey"];

export type Project = components["schemas"]["Project"];
export type ProjectSummary = components["schemas"]["ProjectSummary"];
export type IssueSummary = components["schemas"]["IssueSummary"];
export type Issue = components["schemas"]["Issue"];
export type IssueEvent = components["schemas"]["IssueEvent"];

export const NO_CONNECTION = "That didn’t reach the server. Check your connection, then try again.";

export const api = createClient<paths>({ baseUrl: "/api" });
