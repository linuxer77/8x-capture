"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Confirm } from "@/components/confirm";
import { CopyLink } from "@/components/copy-link";
import { CopyText } from "@/components/copy-text";
import { Initials } from "@/components/initials";
import { LinkButton } from "@/components/link-button";
import { LocalTime } from "@/components/local-time";
import { api, type Workspace } from "@/lib/api";
import { Card, grid } from "../../library/card";

export function WorkspaceView({ workspace }: { workspace: Workspace }) {
  const router = useRouter();
  const { id, name, members, videos } = workspace;
  const [invite, setInvite] = useState(workspace.invite);
  const you = members.find((member) => member.you);

  async function remove(user: string, leaving: boolean) {
    const { error, response } = await api.DELETE("/v1/workspaces/{id}/members/{user}", {
      params: { path: { id, user } },
    });
    if (error && response.status !== 404) return error.message;
    if (leaving) router.push("/workspaces");
    else router.refresh();
  }

  async function removeAll() {
    const { error, response } = await api.DELETE("/v1/workspaces/{id}", { params: { path: { id } } });
    if (error && response.status !== 404) return error.message;
    router.push("/workspaces");
  }

  async function renew() {
    const { data, error } = await api.POST("/v1/workspaces/{id}/invite", { params: { path: { id } } });
    if (!data) return error.message;
    setInvite(data.token);
  }

  return (
    <>
      <div className="mb-10 flex min-h-11 flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <h1 className="page-title min-w-0 wrap-anywhere">{name}</h1>
        {invite && (
          <CopyText variant="primary" text={() => `${location.origin}/join/${invite}`}>
            Copy invite link
          </CopyText>
        )}
      </div>

      {videos.length === 0 ? (
        <div className="max-w-[60ch] rounded-panel bg-surface p-5 ring-1 ring-line-strong">
          <h2 className="text-title-3">No videos here yet</h2>
          <p className="mt-2 text-text-2">
            Open the menu of an uploaded video in Recordings and choose “Add to workspace”.
          </p>
          <LinkButton href="/library" className="mt-4">
            Go to recordings
          </LinkButton>
        </div>
      ) : (
        <ul className={grid}>
          {videos.map((video) => (
            <Card
              key={video.id}
              href={`/v/${video.share_id}`}
              title={video.title}
              durationMs={video.duration_ms}
              picture={
                video.has_poster && (
                  <Image
                    src={`/api/v1/share/${video.share_id}/poster`}
                    alt=""
                    fill
                    unoptimized
                    className="object-cover"
                  />
                )
              }
              details={
                <>
                  <span className="wrap-anywhere">{video.owner_name}</span>
                  <span className="inline-block first-letter:uppercase">
                    <LocalTime at={video.created_at} />
                  </span>
                </>
              }
            >
              <CopyLink shareId={video.share_id} />
            </Card>
          ))}
        </ul>
      )}

      <section aria-labelledby="members" className="mt-16 max-w-2xl">
        <h2 id="members" className="mb-4 text-title-2">
          Members
        </h2>
        <ul className="divide-y divide-line border-y border-line">
          {members.map((member) => (
            <li key={member.id} className="flex min-h-16 items-center gap-3 py-3">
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
                    They lose access at once, and their videos leave the workspace. To keep them from coming back,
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
              <Confirm action="New invite link" doing="Making it…" variant="secondary" title="Make a new invite link?" onConfirm={renew}>
                The old link stops working. People who already joined stay.
              </Confirm>
              <Confirm action="Delete workspace" doing="Deleting…" title={`Delete ${name}?`} onConfirm={removeAll}>
                Members lose access to its videos. The videos stay with the people who made them.
              </Confirm>
            </>
          ) : (
            you && (
              <Confirm action="Leave workspace" doing="Leaving…" title={`Leave ${name}?`} onConfirm={() => remove(you.id, true)}>
                You lose access to its videos, and yours leave with you.
              </Confirm>
            )
          )}
        </div>
      </section>
    </>
  );
}
