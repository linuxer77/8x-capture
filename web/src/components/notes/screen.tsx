"use client";

import { useState } from "react";
import { Button } from "@/components/button";
import { Confirm } from "@/components/confirm";
import { api } from "@/lib/api";
import { Told } from "@/lib/notes/transcribe";
import { canRead, readScreen } from "@/lib/screen/read";

type ScreenProps = {
  videoId: string;
  durationMs: number;
  /** How many lines were read, or nothing if it wasn't tried. */
  lines?: number | null;
  getUrl: () => Promise<string | undefined>;
  onChanged: () => Promise<void>;
};

/** For the owner: whether the text on screen was read, for search and AI. */
export function Screen({ videoId, durationMs, lines, getUrl, onChanged }: ScreenProps) {
  const [progress, setProgress] = useState<number>();
  const [problem, setProblem] = useState<string>();

  async function start() {
    if (!canRead()) return setProblem("This browser can’t read the video. Open this page in Chrome, Edge or Firefox on a computer.");
    setProblem(undefined);
    setProgress(0);
    try {
      const url = await getUrl();
      if (!url) throw new Error("no address");
      // All of it first: the address stops working after ten minutes, and a long video can take longer.
      const response = await fetch(url);
      if (!response.ok) throw new Error(`The video answered ${response.status}`);
      await readScreen(videoId, await response.blob(), durationMs, setProgress);
      await onChanged();
    } catch (error) {
      setProblem(
        (error instanceof Told && error.message) ||
          "The screen couldn’t be read. The video is fine. Check your connection, then try again.",
      );
    }
    setProgress(undefined);
  }

  async function remove() {
    const { error } = await api.DELETE("/v1/videos/{id}/screen", { params: { path: { id: videoId } } });
    if (error) return error.message;
    await onChanged();
  }

  const wasRead = typeof lines === "number";
  return (
    <div className="shrink-0 border-t border-line px-5 py-3">
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-2 text-small font-normal text-text-2">
        {progress !== undefined ? (
          <p role="status">Reading the screen… {Math.round(progress * 100)}%. Keep this page open.</p>
        ) : (
          <>
            <p className="min-w-0 flex-1 basis-36">
              {!wasRead
                ? "Let search and AI use the text on screen. It’s read on your computer."
                : lines
                  ? "Search and AI use the text on screen."
                  : "No readable text was found on screen."}
            </p>
            <div className="flex shrink-0 gap-2">
              <Button onClick={() => void start()}>{wasRead ? "Read again" : "Read the screen"}</Button>
              {!!lines && (
                <Confirm action="Remove" label="Remove text on screen" title="Remove the text on screen?" onConfirm={remove}>
                  Search and AI won’t get it any more. You can read the screen again later.
                </Confirm>
              )}
            </div>
          </>
        )}
      </div>
      {problem && (
        <p role="alert" className="mt-3 text-danger">
          {problem}
        </p>
      )}
    </div>
  );
}
