"use client";

import { ChevronLeft, Film } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Blank } from "@/components/blank";
import { Confirm } from "@/components/confirm";
import { CopyLink } from "@/components/copy-link";
import { CopyText } from "@/components/copy-text";
import { Initials } from "@/components/initials";
import { LinkButton } from "@/components/link-button";
import { LocalTime } from "@/components/local-time";
import { api, type Workspace } from "@/lib/api";
import { count } from "@/lib/format";
import { Card } from "../../library/card";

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
      <Link
        href="/workspaces"
        className="-ml-1 mb-3 inline-flex h-8 items-center gap-1 rounded-small pr-2 text-small text-text-2 hover:text-text pointer-coarse:h-11"
      >
        <ChevronLeft aria-hidden size={16} strokeWidth={1.5} />
        Workspaces
      </Link>
      <div className="mb-8 flex min-h-11 flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="min-w-0">
          <h1 className="page-title wrap-anywhere">{name}</h1>
          <p className="mt-2 text-text-2">
            {count(videos.length, "video")}, {members.length === 1 ? "only you" : count(members.length, "member")}
          </p>
        </div>
        {invite && (
          <CopyText variant="primary" text={() => `${location.origin}/join/${invite}`}>
            Copy invite link
          </CopyText>
        )}
      </div>

      <div className="grid items-start gap-10 xl:grid-cols-[minmax(0,1fr)_21.25rem]">
        {videos.length === 0 ? (
          <div className="prism-rim flex min-h-[23.75rem] flex-col overflow-hidden rounded-video bg-surface p-5">
            <Blank
              icon={Film}
              title="No videos here yet"
              action={
                <LinkButton variant="glass" href="/library">
                  Go to recordings
                </LinkButton>
              }
            >
              Open the menu of an uploaded video in Recordings and choose “Add to workspace”.
            </Blank>
          </div>
        ) : (
          <ul className="grid gap-x-6 gap-y-10 sm:grid-cols-2 min-[1800px]:grid-cols-3">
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

        <section
          aria-labelledby="members"
          className="prism-rim flex flex-col overflow-hidden rounded-video bg-surface xl:sticky xl:top-10 xl:max-h-[calc(100dvh-5rem)]"
        >
          <h2 id="members" className="border-b border-line px-5 py-4 text-title-3">
            Members
          </h2>
          <ul className="min-h-0 flex-1 divide-y divide-line overflow-y-auto overscroll-contain px-5">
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
          <div className="flex flex-wrap gap-2 border-t border-line p-5">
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
                <Confirm action="Delete workspace" doing="Deleting…" title={`Delete ${name}?`} onConfirm={removeAll}>
                  Members lose access to its videos. The videos stay with the people who made them.
                </Confirm>
              </>
            ) : (
              you && (
                <Confirm
                  action="Leave workspace"
                  doing="Leaving…"
                  title={`Leave ${name}?`}
                  onConfirm={() => remove(you.id, true)}
                >
                  You lose access to its videos, and yours leave with you.
                </Confirm>
              )
            )}
          </div>
        </section>
      </div>
    </>
  );
}
