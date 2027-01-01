"use client";

import { ArrowRightIcon, CheckCircleIcon, PlayIcon, RadioButtonIcon, TrashIcon, UserIcon, XIcon } from "@phosphor-icons/react/ssr";
import { type FormEvent, type ReactNode, useState } from "react";
import { Button } from "@/components/button";
import { Initials } from "@/components/initials";
import { LocalTime } from "@/components/local-time";
import { Moment } from "@/components/notes/moment";
import type { Issue, IssueEvent } from "@/lib/api";
import { clock } from "@/lib/format";

type ActivityProps = {
  issue: Issue;
  /** Where the issue's video is, in whole seconds. Missing when it isn't the one on show. */
  second?: number;
  /** Someone began to write, about what they're seeing. */
  onWrite: () => void;
  /** Both return what went wrong, if anything did. */
  onComment: (body: string, atMs?: number) => Promise<string | undefined>;
  onRemove: (id: string) => Promise<string | undefined>;
  onSeek: (ms: number) => void;
  onWatch: (shareId: string) => void;
};

/** Everything that happened, and the box for saying something about it. */
export function Activity({ issue, second, onWrite, onComment, onRemove, onSeek, onWatch }: ActivityProps) {
  const [text, setText] = useState("");
  /** A comment stays at the moment where its writing began. */
  const [at, setAt] = useState<number>();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();
  const { events } = issue;

  async function send(event?: FormEvent) {
    event?.preventDefault();
    if (busy || !text.trim()) return;
    setBusy(true);
    const failure = await onComment(text, at === undefined ? undefined : at * 1000);
    setBusy(false);
    setProblem(failure);
    if (failure) return;
    setText("");
    setAt(undefined);
  }

  return (
    <section aria-label="Activity" className="mt-6">
      {/* One line runs through everything that happened. */}
      {events.length > 0 && (
        <ol className="relative grid gap-5 pb-6 before:absolute before:inset-y-0 before:left-4 before:-ml-px before:w-px before:bg-line-strong">
          {events.map((event) => (
            <Event
              key={event.id}
              event={event}
              onSeek={onSeek}
              onWatch={onWatch}
              onRemove={async () => setProblem(await onRemove(event.id))}
            />
          ))}
        </ol>
      )}
      <form onSubmit={(event) => void send(event)}>
        {problem && (
          <p role="alert" className="mb-3 text-danger">
            {problem}
          </p>
        )}
        <div className="card p-2 focus-within:shadow-[0_0_0_1px_var(--color-control-line)]">
          <textarea
            aria-label="Comment"
            rows={2}
            maxLength={10_000}
            value={text}
            placeholder="Write a comment"
            onChange={(event) => {
              const next = event.target.value;
              if (next && !text && second) {
                onWrite();
                setAt(second);
              }
              if (!next) setAt(undefined);
              setText(next);
            }}
            onKeyDown={(event) => {
              // Enter also picks a word in some languages' keyboards.
              if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) void send(event);
            }}
            className="field-sizing-content block max-h-40 min-h-14 w-full resize-none bg-transparent px-2 py-1.5 text-base outline-none placeholder:text-text-3 sm:text-body"
          />
          <div className="flex items-center justify-between gap-2">
            {at === undefined ? (
              <span />
            ) : (
              <button
                type="button"
                aria-label={`Don’t link this to ${clock(at * 1000)}`}
                onClick={() => setAt(undefined)}
                className="press flex h-8 items-center gap-1.5 rounded-small px-2 font-mono text-small text-text-2 tabular-nums hover:bg-raised hover:text-text pointer-coarse:h-11"
              >
                at {clock(at * 1000)}
                <XIcon aria-hidden size={14} />
              </button>
            )}
            <Button type="submit" aria-disabled={busy || !text.trim()}>
              Comment
            </Button>
          </div>
        </div>
      </form>
    </section>
  );
}

const sign = { "aria-hidden": true, size: 16 };

type EventProps = {
  event: IssueEvent;
  onSeek: (ms: number) => void;
  onWatch: (shareId: string) => void;
  onRemove: () => Promise<void>;
};

function Event({ event, onSeek, onWatch, onRemove }: EventProps) {
  const { kind, body, author_name, created_at, at_ms, share_id, mine } = event;
  if (kind === "assigned") {
    return (
      <Small icon={<UserIcon {...sign} />} at={created_at}>
        <b>{author_name}</b>{" "}
        {!body ? "unassigned it" : body === author_name ? "self-assigned this" : <>assigned it to <b>{body}</b></>}
      </Small>
    );
  }
  if (kind === "moved") {
    return (
      <Small icon={<ArrowRightIcon {...sign} />} at={created_at}>
        <b>{author_name}</b> moved it to <b>{body}</b>
      </Small>
    );
  }
  const words = body && <p className="mt-1 whitespace-pre-line text-body font-normal text-text wrap-anywhere">{body}</p>;
  if (kind !== "comment") {
    const completed = kind === "completed";
    return (
      <Small
        icon={completed ? <CheckCircleIcon {...sign} className="text-done" /> : <RadioButtonIcon {...sign} className="text-success" />}
        at={created_at}
        more={
          <>
            {words}
            {share_id && (
              <Button className="mt-3" onClick={() => onWatch(share_id)}>
                <PlayIcon aria-hidden size={14} fill="currentColor" />
                Watch the fix
              </Button>
            )}
          </>
        }
      >
        <b>{author_name}</b> {completed ? "completed it" : "opened it again"}
      </Small>
    );
  }
  return (
    <li className="relative flex items-start gap-3">
      <Initials name={author_name} />
      <div className="card min-w-0 flex-1">
        <div className="flex min-h-10 items-center justify-between gap-3 border-b border-line pr-1 pl-4">
          <p className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 py-2 text-small text-text-2">
            <span className="text-text wrap-anywhere">{author_name}</span>
            <LocalTime at={created_at} />
            {at_ms != null && <Moment ms={at_ms} onSeek={onSeek} />}
          </p>
          {mine && (
            <Button variant="bare" aria-label="Delete your comment" title="Delete" onClick={() => void onRemove()}>
              <TrashIcon aria-hidden size={14} />
            </Button>
          )}
        </div>
        <div className="px-4 py-3">
          {body && <p className="whitespace-pre-line wrap-anywhere">{body}</p>}
          {share_id && (
            <Button className={body ? "mt-3" : ""} onClick={() => onWatch(share_id)}>
              <PlayIcon aria-hidden size={14} fill="currentColor" />
              Watch the video
            </Button>
          )}
        </div>
      </div>
    </li>
  );
}

/** Something that happened, without a face. */
function Small({ icon, at, more, children }: { icon: ReactNode; at: string; more?: ReactNode; children: ReactNode }) {
  return (
    <li className="relative flex items-start gap-3 text-small font-normal text-text-2 [&_b]:font-medium [&_b]:text-text">
      <span className="grid size-8 shrink-0 place-items-center">
        <span className="grid size-7 place-items-center rounded-full bg-raised ring-4 ring-canvas">{icon}</span>
      </span>
      <div className="min-w-0 flex-1 pt-[0.4375rem] wrap-anywhere">
        {children} <LocalTime at={at} />
        {more}
      </div>
    </li>
  );
}
