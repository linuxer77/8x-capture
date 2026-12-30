"use client";

import Link from "next/link";
import { DeleteRecording } from "@/components/delete-recording";
import { LinkButton } from "@/components/link-button";
import { LoadingMark } from "@/components/loading-mark";
import { Unfinished } from "@/components/unfinished";
import { clock, fileSize, when } from "@/lib/format";
import { useRecordings } from "@/lib/recorder/use-recordings";

export function LocalList() {
  const lists = useRecordings();
  if (lists === undefined) return <LoadingMark />;
  if (lists === null) {
    return (
      <>
        <h1 className="text-title-2">Recordings</h1>
        <p role="alert" className="mt-3 text-danger">
          This browser won’t let us read its storage. Check that this site is allowed to save data,
          then reload the page.
        </p>
      </>
    );
  }
  const { busy, finished, unfinished } = lists;
  if (busy.length + finished.length + unfinished.length === 0) {
    return (
      <div className="mt-[16dvh] text-center">
        <h1 className="text-title-2">Your recordings will appear here</h1>
        <p className="mt-3 text-text-2">They’re kept in this browser, on this computer.</p>
        <LinkButton href="/record" variant="primary" className="mt-6">
          Start recording
        </LinkButton>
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
      <Unfinished />
      <ul className="divide-y divide-line border-y border-line">
        {busy.map((recording) => (
          <li key={recording.id} className="py-4 text-text-2">
            Recording now, started {when(recording.startedAt)}
          </li>
        ))}
        {finished.map((recording) => (
          <li key={recording.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-4">
            <div className="min-w-0">
              <Link href={`/edit/${recording.id}`} className="font-medium underline-offset-4 hover:underline">
                Recording from {when(recording.startedAt)}
              </Link>
              <p className="mt-0.5 text-small font-normal text-text-2">
                <span className="font-mono">{clock(recording.durationMs)}</span>, {fileSize(recording.size)}
              </p>
            </div>
            <DeleteRecording recording={recording} />
          </li>
        ))}
      </ul>
      <p className="mt-6 text-small font-normal text-text-2">
        These are kept in this browser, on this computer. Clearing the site’s data deletes them, and
        so does closing a private window.
      </p>
    </>
  );
}
