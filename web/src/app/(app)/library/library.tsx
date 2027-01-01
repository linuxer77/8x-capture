"use client";

import { ListIcon, MonitorPlayIcon, SquaresFourIcon, VideoCameraIcon } from "@phosphor-icons/react/ssr";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { Blank } from "@/components/blank";
import { Button } from "@/components/button";
import { LinkButton } from "@/components/link-button";
import { LoadingMark } from "@/components/loading-mark";
import { PageHead } from "@/components/page-head";
import { StartRecording } from "@/components/start-recording";
import { Unfinished } from "@/components/unfinished";
import type { OwnVideo } from "@/lib/api";
import { when } from "@/lib/format";
import { useRecordings } from "@/lib/recorder/use-recordings";
import { useKept } from "@/lib/use-kept";
import { layouts, type View } from "./card";
import { LocalCard } from "./local-card";
import { VideoCard } from "./video-card";

export type Shared =
  | { state: "signed-out" | "failed" }
  | { state: "loaded"; videos: OwnVideo[]; next?: string; older: boolean };

/** Every video they have, in one list. Where each one is, is said under its title. */
export function Library({ shared }: { shared: Shared }) {
  const router = useRouter();
  const lists = useRecordings();
  const [view, setView] = useKept<View>("videos", ["gallery", "list"]);
  if (lists === undefined) {
    return (
      <>
        <Top />
        <LoadingMark />
      </>
    );
  }

  const videos = shared.state === "loaded" ? shared.videos : [];
  const older = shared.state === "loaded" && shared.older;
  const finished = older ? [] : (lists?.finished ?? []);
  const listed = new Set(videos.map((video) => video.id));
  // One that's already listed isn't shown a second time.
  const local = finished.filter(({ shared }) => !shared || !listed.has(shared.id));
  const originals = new Map((lists?.finished ?? []).flatMap(({ id, shared }) => (shared ? [[shared.id, id] as const] : [])));
  const busy = older ? [] : (lists?.busy ?? []);
  const unfinished = older ? 0 : (lists?.unfinished.length ?? 0);
  const all = [
    ...local.map((recording) => ({
      at: recording.startedAt,
      card: <LocalCard key={recording.id} view={view} recording={recording} />,
    })),
    ...videos.map((video) => ({
      at: Date.parse(video.created_at),
      card: <VideoCard key={video.id} view={view} video={video} original={originals.get(video.id)} />,
    })),
  ].sort((a, b) => b.at - a.at);
  const only = local.filter(({ shared }) => !shared).length;
  const empty = lists && !all.length && !busy.length && !unfinished && shared.state !== "failed" && !older;

  if (empty) {
    return (
      <>
        <Top />
        <div className="card grid min-h-96 p-5">
          <Blank
            icon={VideoCameraIcon}
            title="Record your first video"
            action={
              <div className="flex flex-wrap items-center justify-center gap-3">
                <StartRecording />
                {shared.state === "signed-out" && <LinkButton href="/sign-in?next=/library">Sign in</LinkButton>}
              </div>
            }
          >
            Show a bug, hide what’s private, and send a link.
            {shared.state === "signed-out" && " Sign in to see the ones you’ve shared."}
          </Blank>
        </div>
      </>
    );
  }

  return (
    <>
      <Top>
        <StartRecording />
      </Top>
      {lists === null && (
        <p role="alert" className="mb-8 text-danger">
          This browser won’t let us read its storage, so recordings on this computer can’t be shown. Check that this
          site is allowed to save data, then reload the page.
        </p>
      )}
      {shared.state === "failed" && (
        <div role="alert" className="card mb-8 flex flex-wrap items-center justify-between gap-4 p-4">
          <p className="text-danger">Your shared videos couldn’t be loaded. They’re still safe.</p>
          <Button onClick={() => router.refresh()}>Try again</Button>
        </div>
      )}
      {!older && <Unfinished />}
      {busy.map((recording) => (
        <p key={recording.id} className="card mb-6 flex items-center gap-3 p-4">
          <span aria-hidden className="recording-pulse size-2.5 rounded-full bg-record" />
          Recording now, started {when(recording.startedAt)}
        </p>
      ))}
      {all.length > 0 && (
        <>
          <Views value={view} onChange={setView} />
          <ul className={layouts[view]}>{all.map(({ card }) => card)}</ul>
        </>
      )}
      {only > 0 && (
        <p className="mt-10 text-small font-normal text-text-2">
          {only === 1 ? "One video is" : `${only} videos are`} only on this computer. Clearing this site’s data, or closing a
          private window, deletes {only === 1 ? "it" : "them"}.
          {shared.state === "signed-out" && " Sign in to see the ones you’ve shared."}
        </p>
      )}
      {shared.state === "loaded" && (older || shared.next) && (
        <div className="mt-10 flex gap-3">
          {older && <LinkButton href="/library">Newest</LinkButton>}
          {shared.next && <LinkButton href={`/library?before=${shared.next}`}>Older videos</LinkButton>}
        </div>
      )}
    </>
  );
}

const views = [
  { view: "gallery", name: "Gallery", icon: SquaresFourIcon },
  { view: "list", name: "List", icon: ListIcon },
] as const;

function Views({ value, onChange }: { value: View; onChange: (view: View) => void }) {
  return (
    <div role="group" aria-label="Show as" className="mb-4 flex gap-1">
      {views.map(({ view, name, icon: Icon }) => (
        <button
          key={view}
          type="button"
          aria-pressed={value === view}
          onClick={() => onChange(view)}
          className="press flex h-8 items-center gap-2 rounded-control px-2.5 font-medium text-text-2 hover:text-text aria-pressed:bg-line-strong aria-pressed:text-text pointer-coarse:h-11"
        >
          <Icon aria-hidden size={16} weight={value === view ? "fill" : "regular"} />
          {name}
        </button>
      ))}
    </div>
  );
}

function Top({ children }: { children?: ReactNode }) {
  return (
    <PageHead icon={MonitorPlayIcon} title="Videos">
      {children}
    </PageHead>
  );
}
