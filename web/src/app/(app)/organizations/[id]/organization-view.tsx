"use client";

import { Tabs, TabsList, TabsPanel, TabsTab } from "@ui-sdk/react/tabs";
import { PlayIcon, RadioButtonIcon, UsersThreeIcon } from "@phosphor-icons/react/ssr";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Blank } from "@/components/blank";
import { Confirm } from "@/components/confirm";
import { CopyLink } from "@/components/copy-link";
import { CopyText } from "@/components/copy-text";
import { Initials } from "@/components/initials";
import { LinkButton } from "@/components/link-button";
import { LocalTime } from "@/components/local-time";
import { Poster } from "@/components/poster";
import { tab, tabCount, tabs } from "@/components/tab";
import { api, type ProjectSummary, type Workspace } from "@/lib/api";
import { Card, grid } from "../../library/card";
import { ProjectCards } from "../../projects/project-cards";

/** Like an organization on GitHub: its projects, its videos and its people. */
export function OrganizationView({ workspace, projects }: { workspace: Workspace; projects: ProjectSummary[] }) {
  const router = useRouter();
  const { id, name, members, videos } = workspace;
  const [invite, setInvite] = useState(workspace.invite);
  const you = members.find((member) => member.you);

  async function remove(user: string, leaving: boolean) {
    const { error, response } = await api.DELETE("/v1/workspaces/{id}/members/{user}", {
      params: { path: { id, user } },
    });
    if (error && response.status !== 404) return error.message;
    if (leaving) router.push("/organizations");
    else router.refresh();
  }

  async function removeAll() {
    const { error, response } = await api.DELETE("/v1/workspaces/{id}", { params: { path: { id } } });
    if (error && response.status !== 404) return error.message;
    router.push("/organizations");
  }

  async function renew() {
    const { data, error } = await api.POST("/v1/workspaces/{id}/invite", { params: { path: { id } } });
    if (!data) return error.message;
    setInvite(data.token);
  }

  return (
    <Tabs defaultValue="projects">
      <div className="border-b border-line">
        <div className="shell">
          <div className="flex min-h-14 flex-wrap items-center justify-between gap-x-6 gap-y-2">
            <h1 className="min-w-0 text-title-3 wrap-anywhere">{name}</h1>
            {invite && (
              <CopyText variant="primary" text={() => `${location.origin}/join/${invite}`}>
                Copy invite link
              </CopyText>
            )}
          </div>
          <TabsList aria-label={name} className={tabs}>
            {[
              { value: "projects", label: "Projects", icon: RadioButtonIcon, count: projects.length },
              { value: "videos", label: "Videos", icon: PlayIcon, count: videos.length },
              { value: "people", label: "People", icon: UsersThreeIcon, count: members.length },
            ].map(({ value, label, icon: Icon, count }) => (
              <TabsTab key={value} value={value} className={tab}>
                <Icon aria-hidden size={16} />
                {label}
                {count > 0 && <span className={tabCount}>{count}</span>}
              </TabsTab>
            ))}
          </TabsList>
        </div>
      </div>

      <TabsPanel value="projects" className="shell pt-6">
        {projects.length ? (
          <ProjectCards within projects={projects} />
        ) : (
          <div className="card grid min-h-96 p-5">
            <Blank icon={RadioButtonIcon} title="No projects yet" action={<LinkButton href="/projects">Go to projects</LinkButton>}>
              A project holds the issues of one product.
            </Blank>
          </div>
        )}
      </TabsPanel>

      <TabsPanel value="videos" className="shell pt-6">
        {videos.length ? (
          <ul className={grid}>
            {videos.map((video) => (
              <Card
                key={video.id}
                href={`/v/${video.share_id}`}
                title={video.title}
                durationMs={video.duration_ms}
                picture={
                  video.has_poster && (
                    <Poster shareId={video.share_id} />
                  )
                }
                details={
                  <>
                    <span className="wrap-anywhere">{video.owner_name}</span>
                  </>
                }
            date={<span className="inline-block first-letter:uppercase"><LocalTime at={video.created_at} /></span>}
              >
                <CopyLink small shareId={video.share_id} />
              </Card>
            ))}
          </ul>
        ) : (
          <div className="card grid min-h-96 p-5">
            <Blank icon={PlayIcon} title="No videos here yet" action={<LinkButton href="/library">Go to videos</LinkButton>}>
              Open the menu of an uploaded video and choose “Add to organization”.
            </Blank>
          </div>
        )}
      </TabsPanel>

      <TabsPanel value="people" className="shell pt-6">
        <ul className="card divide-y divide-line">
          {members.map((member) => (
            <li key={member.id} className="flex min-h-14 items-center gap-3 px-4 py-2">
              <Initials name={member.name} />
              <span className="min-w-0 flex-1 wrap-anywhere">
                {member.name}
                {member.you && <span className="text-text-2"> (you)</span>}
              </span>
              {member.owner ? (
                <span className="text-small font-normal text-text-2">Owner</span>
              ) : (
                you?.owner && (
                  <Confirm
                    action="Remove"
                    label={`Remove ${member.name}`}
                    title={`Remove ${member.name}?`}
                    onConfirm={() => remove(member.id, false)}
                  >
                    They lose access at once, and their videos leave the organization. To keep them from coming back,
                    make a new invite link too.
                  </Confirm>
                )
              )}
            </li>
          ))}
        </ul>
        <div className="mt-6 flex flex-wrap gap-3">
          {you?.owner ? (
            <>
              <Confirm
                action="New invite link"
                doing="Making it…"
                variant="secondary"
                title="Make a new invite link?"
                onConfirm={renew}
              >
                The old link stops working. People who already joined stay.
              </Confirm>
              <Confirm action="Delete organization" doing="Deleting…" title={`Delete ${name}?`} onConfirm={removeAll}>
                Members lose access to its videos. The videos stay with the people who made them.
              </Confirm>
            </>
          ) : (
            you && (
              <Confirm
                action="Leave organization"
                doing="Leaving…"
                title={`Leave ${name}?`}
                onConfirm={() => remove(you.id, true)}
              >
                You lose access to its videos, and yours leave with you.
              </Confirm>
            )
          )}
        </div>
      </TabsPanel>
    </Tabs>
  );
}
