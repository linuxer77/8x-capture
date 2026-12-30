"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/button";
import { Confirm } from "@/components/confirm";
import { api, type Notes, type ScreenLine } from "@/lib/api";
import { clock } from "@/lib/format";
import { Told } from "@/lib/notes/transcribe";
import { screenMarkdown } from "@/lib/notes/text";
import { canRead, readScreen } from "@/lib/screen/read";
import { appeared } from "@/lib/screen/text";
import { MarkdownButtons } from "./markdown-buttons";

type ScreenProps = {
  /** Only for the owner. */
  videoId?: string;
  shareId: string;
  title: string;
  durationMs: number;
  notes: Notes;
  lines: ScreenLine[];
  getUrl: () => Promise<string | undefined>;
  onSeek: (ms: number) => void;
  onChanged: () => Promise<void>;
};

/** Everything that could be read on screen, by when it appeared. */
export function Screen({ videoId, shareId, title, durationMs, notes, lines, getUrl, onSeek, onChanged }: ScreenProps) {
  const [progress, setProgress] = useState<number>();
  const [problem, setProblem] = useState<string>();
  const moments = useMemo(() => appeared(lines), [lines]);

  async function start() {
    if (!videoId) return;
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
    if (!videoId) return;
    const { error } = await api.DELETE("/v1/videos/{id}/screen", { params: { path: { id: videoId } } });
    if (error) return error.message;
    await onChanged();
  }

  if (progress !== undefined) {
    return <p role="status">Reading the screen… {Math.round(progress * 100)}%. Keep this page open.</p>;
  }
  if (notes.screen_lines) {
    return (
      <>
        <p className="mb-4 text-text-2">Pause the video and select any text right on the picture. Check brackets and quotes in code: they can be misread.</p>
        <ol className="-mx-3 max-h-[420px] overflow-y-auto overscroll-contain">
          {moments.map(({ at, texts }) => (
            <li key={at}>
              <button
                type="button"
                onClick={() => onSeek(at)}
                className="flex min-h-10 w-full items-baseline gap-4 rounded-control px-3 py-2 text-left hover:bg-surface"
              >
                <span className="font-mono text-small text-text-2 tabular-nums">{clock(at)}</span>
                <span className="line-clamp-4 min-w-0 wrap-anywhere">
                  {texts.map((text, index) => (
                    <span key={index}>
                      <span className="mr-3">{text}</span>{" "}
                    </span>
                  ))}
                </span>
              </button>
            </li>
          ))}
        </ol>
        <div className="mt-6 flex flex-wrap gap-3">
          <MarkdownButtons
            name={`${title} on screen`}
            write={() => screenMarkdown(title, moments, `${location.origin}/v/${shareId}`)}
          />
          {videoId && (
            <Confirm action="Remove" label="Remove text on screen" title="Remove the text on screen?" onConfirm={remove}>
              It can’t be searched or selected any more, and AI won’t get it. You can read the screen again later.
            </Confirm>
          )}
        </div>
      </>
    );
  }
  if (notes.screen_lines === 0) return <p>No text was found on screen in this video.</p>;
  return (
    <div className="max-w-[60ch]">
      <p className="text-text-2">
        Read the text in the picture, so it can be selected, searched and used by Ask AI and the handoff. It’s read on your
        computer from the shared copy, so what you hid stays hidden.
      </p>
      <Button className="mt-4" onClick={() => void start()}>
        Read the screen
      </Button>
      {problem && (
        <p role="alert" className="mt-3 text-danger">
          {problem}
        </p>
      )}
    </div>
  );
}
