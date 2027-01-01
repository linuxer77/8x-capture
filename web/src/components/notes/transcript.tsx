"use client";

import { ClosedCaptioningIcon, PencilSimpleIcon } from "@phosphor-icons/react/ssr";
import { useEffect, useRef, useState } from "react";
import { Blank } from "@/components/blank";
import { Button } from "@/components/button";
import { Confirm } from "@/components/confirm";
import { api, type Bookmark, type Line, type Notes } from "@/lib/api";
import { clock } from "@/lib/format";
import { transcriptMarkdown } from "@/lib/notes/text";
import { Told, transcribe } from "@/lib/notes/transcribe";
import { MarkdownButtons } from "./markdown-buttons";

type TranscriptProps = {
  /** Only for the owner. */
  videoId?: string;
  shareId: string;
  title: string;
  bookmarks: Bookmark[];
  notes: Notes;
  /** The line being said right now. */
  current?: number;
  getUrl: () => Promise<string | undefined>;
  onSeek: (ms: number) => void;
  onChanged: () => Promise<void>;
};

export function Transcript({ videoId, shareId, title, bookmarks, notes, current, getUrl, onSeek, onChanged }: TranscriptProps) {
  const [progress, setProgress] = useState<number>();
  const [problem, setProblem] = useState<string>();
  const [quiet, setQuiet] = useState(false);
  const { transcript: status, lines } = notes;

  async function start() {
    if (!videoId) return;
    setProblem(undefined);
    setProgress(0);
    try {
      const url = await getUrl();
      if (!url) throw new Error("no address");
      setQuiet(!(await transcribe(videoId, url, setProgress)));
      await onChanged();
    } catch (error) {
      setProblem(
        (error instanceof Told && error.message) ||
          "The sound couldn’t be sent. The video is fine. Check your connection, then try again.",
      );
    }
    setProgress(undefined);
  }

  async function remove() {
    if (!videoId) return;
    const { error } = await api.DELETE("/v1/videos/{id}/transcript", { params: { path: { id: videoId } } });
    if (error) return error.message;
    await onChanged();
  }

  const trouble = problem && (
    <p role="alert" className="mt-3 text-danger">
      {problem}
    </p>
  );

  if (status === "ready") {
    return (
      <>
        <Lines videoId={videoId} lines={lines} current={current} onSeek={onSeek} onChanged={onChanged} />
        <div className="mt-6 flex flex-wrap gap-3">
          <MarkdownButtons
            name={`${title} transcript`}
            write={() => transcriptMarkdown(title, lines, bookmarks, `${location.origin}/v/${shareId}`)}
          />
          {videoId && (
            <Confirm action="Remove transcript" title="Remove the transcript?" onConfirm={remove}>
              The captions and your corrections go with it.
            </Confirm>
          )}
        </div>
        {trouble}
      </>
    );
  }
  if (progress !== undefined) {
    return <p role="status">Preparing the sound… {Math.round(progress * 100)}%. Keep this page open.</p>;
  }
  if (status === "working") {
    return <p role="status">Writing the transcript. You can leave this page.</p>;
  }
  if (quiet || status === "silent") return <p role="status">No speech found in this video.</p>;
  return (
    <Blank
      icon={ClosedCaptioningIcon}
      title={status === "failed" ? "The transcript couldn’t be made" : "Turn what’s said into text"}
      action={
        <Button onClick={() => void start()}>
          {status === "failed" ? "Try again" : "Make a transcript"}
        </Button>
      }
    >
      <p>
        {status === "failed"
          ? "The video is fine, and this didn’t count towards your monthly limit."
          : "You get a transcript and captions. The sound goes to Deepgram, a speech-to-text service. Neither of us keeps it."}
      </p>
      {trouble}
    </Blank>
  );
}

type LinesProps = Pick<TranscriptProps, "videoId" | "current" | "onSeek" | "onChanged"> & { lines: Line[] };

function Lines({ videoId, lines, current, onSeek, onChanged }: LinesProps) {
  const box = useRef<HTMLOListElement>(null);
  const [editing, setEditing] = useState<number>();

  // Only the list moves, never the page. It stays put for someone reading or using it.
  useEffect(() => {
    const list = box.current;
    const line = list?.querySelector<HTMLElement>("[aria-current]");
    if (!list || !line || list.matches(":hover, :focus-within")) return;
    list.scrollTop = line.offsetTop - list.clientHeight / 2 + line.clientHeight / 2;
  }, [current]);

  return (
    <ol ref={box} className="relative -mx-3 max-h-[26.25rem] overflow-y-auto overscroll-contain lg:max-h-none lg:min-h-40 lg:flex-1 lg:basis-0">
      {lines.map((line) => (
        <li
          key={line.id}
          aria-current={line.id === current || undefined}
          className="group flex items-start rounded-control aria-current:bg-raised"
        >
          {editing === line.id && videoId ? (
            <LineField
              videoId={videoId}
              line={line}
              onDone={async (saved) => {
                if (saved) await onChanged();
                setEditing(undefined);
              }}
            />
          ) : (
            <>
              <button
                type="button"
                onClick={() => onSeek(line.start_ms)}
                className="flex min-h-10 min-w-0 flex-1 items-baseline gap-4 rounded-control px-3 py-2 text-left hover:bg-raised"
              >
                <span className="font-mono text-small text-text-2 tabular-nums">{clock(line.start_ms)}</span>
                <span className="min-w-0 wrap-anywhere">{line.text}</span>
              </button>
              {videoId && (
                <button
                  type="button"
                  onClick={() => setEditing(line.id)}
                  aria-label={`Correct the line at ${clock(line.start_ms)}`}
                  title="Correct this line"
                  className="press grid size-10 shrink-0 place-items-center rounded-control text-text-2 opacity-0 group-hover:opacity-100 hover:bg-raised hover:text-text focus-visible:opacity-100 pointer-coarse:size-11 pointer-coarse:opacity-100"
                >
                  <PencilSimpleIcon aria-hidden size={16} />
                </button>
              )}
            </>
          )}
        </li>
      ))}
    </ol>
  );
}

type LineFieldProps = { videoId: string; line: Line; onDone: (saved: boolean) => Promise<void> };

function LineField({ videoId, line, onDone }: LineFieldProps) {
  const [text, setText] = useState(line.text);
  const [problem, setProblem] = useState<string>();

  async function save() {
    if (text.trim() === line.text) return onDone(false);
    const { response, error } = await api
      .PATCH("/v1/videos/{id}/transcript/{line}", {
        params: { path: { id: videoId, line: line.id } },
        body: { text },
      })
      .catch(() => ({ response: undefined, error: undefined }));
    if (response?.ok) await onDone(true);
    else setProblem(error?.message ?? "This couldn’t be saved. Try again.");
  }

  return (
    <form
      className="flex-1 px-3 py-2"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <textarea
        autoFocus
        rows={2}
        maxLength={1000}
        aria-label={`Line at ${clock(line.start_ms)}`}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape") void onDone(false);
          if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault();
            void save();
          }
        }}
        className={`${area} py-2`}
      />
      <div className="mt-2 flex gap-2">
        <Button type="submit">Save</Button>
        <Button onClick={() => void onDone(false)}>Cancel</Button>
      </div>
      {problem && (
        <p role="alert" className="mt-2 text-small text-danger">
          {problem}
        </p>
      )}
    </form>
  );
}

export const area =
  "block w-full resize-y rounded-control bg-canvas px-3 text-base ring-1 ring-inset ring-control-line hover:ring-text-2 focus:outline-none focus:ring-2 focus:ring-text sm:text-body";
