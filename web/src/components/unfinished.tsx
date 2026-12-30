"use client";

import { DeleteRecording } from "@/components/delete-recording";
import { LinkButton } from "@/components/link-button";
import { clock, when } from "@/lib/format";
import { useRecordings } from "@/lib/recorder/use-recordings";

/** Offers back recordings that a crash or a closed tab cut short. */
export function Unfinished() {
  const lists = useRecordings();
  if (!lists?.unfinished.length) return null;
  return (
    <ul className="mb-10 space-y-3 @container" aria-label="Unfinished recordings">
      {lists.unfinished.map((recording) => (
        <li key={recording.id} className="gap-6 rounded-panel bg-surface p-5 ring-1 ring-line-strong @2xl:flex @2xl:items-center">
          <div className="min-w-0 flex-1">
            <p className="text-title-3">Unfinished recording</p>
            <p className="mt-1 text-text-2">
              {recording.durationMs ? `${clock(recording.durationMs)} long, from` : "From"}{" "}
              {when(recording.startedAt)}. It’s safe on this computer.
            </p>
          </div>
          <div className="mt-4 flex @2xl:mt-0 flex-wrap items-center gap-3">
            <LinkButton href={`/edit/${recording.id}`}>Recover</LinkButton>
            <DeleteRecording recording={recording} />
          </div>
        </li>
      ))}
    </ul>
  );
}
