"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/button";
import { DeleteRecording } from "@/components/delete-recording";
import { LinkButton } from "@/components/link-button";
import { LoadingMark } from "@/components/loading-mark";
import { Unfinished } from "@/components/unfinished";
import type { OwnVideo } from "@/lib/api";
import { clock, fileSize, when } from "@/lib/format";
import { useRecordings } from "@/lib/recorder/use-recordings";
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
      <div className="mt-[16dvh] text-center">
        <h1 className="text-title-2">Your recordings will appear here</h1>
        <p className="mt-3 text-text-2">
          {shared.state === "signed-out"
            ? "They’re kept in this browser, on this computer. Sign in to see the ones you’ve shared."
            : "They’re kept in this browser, on this computer, until you share them."}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {shared.state === "signed-out" && <LinkButton href="/sign-in?next=/library">Sign in</LinkButton>}
          <LinkButton href="/record" variant="primary">
            Start recording
          </LinkButton>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="mb-8 flex items-center justify-between gap-6">
        <h1 className="text-title-2">Recordings</h1>
        <LinkButton href="/record" variant="primary">
          Start recording
        </LinkButton>
      </div>

      {lists === null && (
        <p role="alert" className="mb-10 text-danger">
          This browser won’t let us read its storage, so recordings on this computer can’t be shown.
          Check that this site is allowed to save data, then reload the page.
        </p>
      )}
      {lists && !empty && !older && (
        <section aria-labelledby="local" className="mb-12">
          <h2 id="local" className="mb-4 text-title-3">
            Only on this computer
          </h2>
          <Unfinished />
          {busy.length + local.length > 0 && (
            <ul className="divide-y divide-line border-y border-line">
              {busy.map((recording) => (
                <li key={recording.id} className="py-4 text-text-2">
                  Recording now, started {when(recording.startedAt)}
                </li>
              ))}
              {local.map((recording) => (
                <li key={recording.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-4">
                  <div className="min-w-0 flex-1 basis-60">
                    <Link
                      href={`/edit/${recording.id}`}
                      className="line-clamp-2 font-medium wrap-anywhere underline-offset-4 hover:underline"
                    >
                      {recording.title ?? `Recording from ${when(recording.startedAt)}`}
                    </Link>
                    <p className="mt-0.5 text-small font-normal text-text-2">
                      <span className="font-mono">{clock(recording.durationMs)}</span>, {fileSize(recording.size)}
                      {recording.title && `, ${when(recording.startedAt)}`}
                      {recording.shared?.ready && ", original of a shared video"}
                    </p>
                  </div>
                  <DeleteRecording recording={recording} />
                </li>
              ))}
            </ul>
          )}
          <p className="mt-4 text-small font-normal text-text-2">
            Clearing this site’s data deletes these, and so does closing a private window.
          </p>
        </section>
      )}

      {shared.state === "signed-out" && (
        <p className="text-text-2">
          <Link href="/sign-in?next=/library" className="text-link text-text">
            Sign in
          </Link>{" "}
          to see the videos you’ve shared.
        </p>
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
          <h2 id="shared" className="mb-4 text-title-3">
            Uploaded
          </h2>
          <VideoGrid videos={videos} originals={originals} />
          <div className="mt-10 flex gap-3">
            {older && <LinkButton href="/library">Newest</LinkButton>}
            {shared.next && <LinkButton href={`/library?before=${shared.next}`}>Older videos</LinkButton>}
          </div>
        </section>
      )}
    </>
  );
}
