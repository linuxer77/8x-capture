"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { Button } from "@/components/button";
import { LinkButton } from "@/components/link-button";
import { LoadingMark } from "@/components/loading-mark";
import { Unfinished } from "@/components/unfinished";
import type { OwnVideo } from "@/lib/api";
import { when } from "@/lib/format";
import { useRecordings } from "@/lib/recorder/use-recordings";
import { LocalGrid } from "./local-grid";
import { VideoGrid } from "./video-grid";

export type Shared =
  | { state: "signed-out" | "failed" }
  | { state: "loaded"; videos: OwnVideo[]; next?: string; older: boolean };

export function Library({ shared }: { shared: Shared }) {
  const router = useRouter();
  const lists = useRecordings();
  if (lists === undefined) return <LoadingMark />;

  const videos = shared.state === "loaded" ? shared.videos : [];
  const older = shared.state === "loaded" && shared.older;
  const listed = new Set(videos.map((video) => video.id));
  // One that's already in the grid isn't shown a second time.
  const local = (lists?.finished ?? []).filter(({ shared }) => !shared || !listed.has(shared.id));
  const busy = lists?.busy ?? [];
  const originals = new Map(
    (lists?.finished ?? []).flatMap(({ id, shared }) => (shared ? [[shared.id, id] as const] : [])),
  );
  const empty = local.length + busy.length + (lists?.unfinished.length ?? 0) === 0;

  if (lists && empty && videos.length === 0 && shared.state !== "failed" && !older) {
    return (
      <div className="flex flex-col items-center pt-[4dvh] text-center">
        {/* Lighten drops the picture's black background into ours. */}
        <Image
          src="/glass-x.webp"
          alt=""
          width={440}
          height={248}
          className="-mb-6 max-w-full mask-b-from-60% mask-b-to-78% mix-blend-lighten grayscale"
        />
        <h2 className="text-title-2">Your recordings will appear here</h2>
        <p className="mt-3 max-w-[62ch] text-text-2">
          They stay in this browser, on this computer, until you share them.
          {shared.state === "signed-out" && " Sign in to see the ones you’ve shared."}
        </p>
        {shared.state === "signed-out" && (
          <LinkButton href="/sign-in?next=/library" className="mt-6">
            Sign in
          </LinkButton>
        )}
      </div>
    );
  }

  return (
    <>
      {lists === null && (
        <p role="alert" className="mb-10 text-danger">
          This browser won’t let us read its storage, so recordings on this computer can’t be shown.
          Check that this site is allowed to save data, then reload the page.
        </p>
      )}
      {lists && !empty && !older && (
        <section aria-labelledby="local" className="mb-16">
          <h2 id="local" className="text-title-2">
            Only on this computer
          </h2>
          <p className="mt-1 mb-6 text-text-2">
            Clearing this site’s data deletes these, and so does closing a private window.
          </p>
          <Unfinished />
          {busy.map((recording) => (
            <p
              key={recording.id}
              className="mb-6 flex items-center gap-3 rounded-panel bg-surface p-5 ring-1 ring-line-strong"
            >
              <span aria-hidden className="recording-pulse size-2.5 rounded-full bg-record" />
              Recording now, started {when(recording.startedAt)}
            </p>
          ))}
          <LocalGrid recordings={local} />
        </section>
      )}

      {shared.state === "signed-out" && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-panel bg-surface p-5 ring-1 ring-line-strong">
          <p>Sign in to see the videos you’ve shared.</p>
          <LinkButton href="/sign-in?next=/library">Sign in</LinkButton>
        </div>
      )}
      {shared.state === "failed" && (
        <div role="alert">
          <p className="text-danger">Your shared videos couldn’t be loaded. They’re still safe.</p>
          <Button className="mt-4" onClick={() => router.refresh()}>
            Try again
          </Button>
        </div>
      )}
      {shared.state === "loaded" && (videos.length > 0 || older) && (
        <section aria-labelledby="shared">
          <h2 id="shared" className="mb-6 text-title-2">
            Uploaded
          </h2>
          <VideoGrid videos={videos} originals={originals} />
          <div className="mt-12 flex gap-3">
            {older && <LinkButton href="/library">Newest</LinkButton>}
            {shared.next && <LinkButton href={`/library?before=${shared.next}`}>Older videos</LinkButton>}
          </div>
        </section>
      )}
    </>
  );
}
