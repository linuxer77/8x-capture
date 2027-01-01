"use client";

import { ChatCircleIcon, TrashIcon } from "@phosphor-icons/react/ssr";
import { type FormEvent, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/button";
import { LocalTime } from "@/components/local-time";
import { Initials } from "@/components/initials";
import { api, type Comment, type Comments as CommentsData } from "@/lib/api";
import { clock } from "@/lib/format";
import { Moment } from "./moment";

const REACTIONS = { "👍": "Thumbs up", "❤️": "Heart", "😂": "Laughing", "🎉": "Celebration", "👀": "Looking" };
const NAME = "commenter-name";
const NO_CONNECTION = "That didn’t reach the server. Check your connection, then try again.";

type CommentsProps = {
  shareId: string;
  /** Only for the owner. */
  videoId?: string;
  signedIn: boolean;
  data: CommentsData;
  /** Where the video is, in whole seconds. */
  second: number;
  onSeek: (ms: number) => void;
  /** Someone began to write, about what they're seeing. */
  onWrite: () => void;
  onChanged: () => Promise<void>;
};

export function Comments({ shareId, videoId, signedIn, data, second, onSeek, onWrite, onChanged }: CommentsProps) {
  const [text, setText] = useState("");
  /** A comment stays at the moment where its writing began. */
  const [from, setFrom] = useState<number>();
  const saved = useSyncExternalStore(
    () => () => {},
    () => localStorage.getItem(NAME) ?? "",
    () => "",
  );
  const [typed, setTyped] = useState<string>();
  const name = typed ?? saved;
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();
  const at = from ?? second;

  // They're in the order of the video, so a new one can land out of view.
  const list = useRef<HTMLUListElement>(null);
  const [added, setAdded] = useState<string>();
  const there = data.comments.some(({ id }) => id === added);
  useEffect(() => {
    const row = there && list.current?.querySelector<HTMLElement>(`[data-id="${added}"]`);
    if (row) list.current?.scrollTo({ top: row.offsetTop - 16 });
  }, [added, there]);

  const path = { params: { path: { share_id: shareId } } };

  async function add(kind: Comment["kind"], body: string) {
    if (busy) return false;
    setBusy(true);
    const { data, error } = await api
      .POST("/v1/share/{share_id}/comments", {
        ...path,
        body: { at_ms: at * 1000, kind, body, name: signedIn ? undefined : name },
      })
      .catch(() => ({ data: undefined, error: undefined }));
    setProblem(data ? undefined : (error?.message ?? NO_CONNECTION));
    if (data) {
      setAdded(data.id);
      await onChanged();
    }
    setBusy(false);
    return Boolean(data);
  }

  async function send(event?: FormEvent) {
    event?.preventDefault();
    if (!(await add("text", text))) return;
    if (!signedIn) localStorage.setItem(NAME, name);
    setText("");
    setFrom(undefined);
  }

  async function remove(id: string) {
    const { response } = await api
      .DELETE("/v1/share/{share_id}/comments/{id}", { params: { path: { share_id: shareId, id } } })
      .catch(() => ({ response: undefined }));
    setProblem(response?.ok || response?.status === 404 ? undefined : NO_CONNECTION);
    await onChanged();
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {data.comments.length > 0 ? (
        <ul
          ref={list}
          className="relative -mr-3 divide-y divide-line overflow-y-auto overscroll-contain pr-3 max-lg:max-h-[60dvh] lg:min-h-40 lg:flex-1 lg:basis-0"
        >
          {data.comments.map((comment) => (
            <li key={comment.id} data-id={comment.id} className="flex items-start gap-3 py-4 first:pt-0">
              <Initials name={comment.author ?? "Guest"} />
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-small text-text-2">
                  <span className="wrap-anywhere text-text">{comment.author ?? "A guest"}</span>
                  <Moment ms={comment.at_ms} onSeek={onSeek} />
                  <span>
                    {comment.by_owner && "Owner, "}
                    <LocalTime at={comment.created_at} />
                  </span>
                </p>
                <p className={`mt-1 whitespace-pre-line wrap-anywhere ${comment.kind === "reaction" ? "text-lg" : ""}`}>
                  {comment.body}
                </p>
              </div>
              {(comment.mine || videoId) && (
                <button
                  type="button"
                  onClick={() => void remove(comment.id)}
                  aria-label={`Delete ${comment.kind === "reaction" ? "reaction" : "comment"} by ${comment.author ?? "a guest"} at ${clock(comment.at_ms)}`}
                  title="Delete"
                  className="press grid size-10 shrink-0 place-items-center rounded-control text-text-2 hover:bg-raised hover:text-text pointer-coarse:size-11"
                >
                  <TrashIcon aria-hidden size={16} />
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <div className="grid flex-1 place-content-center justify-items-center py-8 text-center">
          <ChatCircleIcon aria-hidden size={20} className="mb-3 text-text-2" />
          <p className="font-medium">{data.on ? "No comments yet" : "Comments are off"}</p>
          <p className="mt-1 text-text-2">
            {data.on ? "Pause anywhere and say what you see." : "Only you can see this tab."}
          </p>
        </div>
      )}
      {data.comments.length > 0 && !data.on && (
        <p className="mt-4 shrink-0 text-text-2">Comments are off. Only you can see this tab.</p>
      )}
      {problem && (
        <p role="alert" className="mt-3 shrink-0 text-danger">
          {problem}
        </p>
      )}
      {data.on && (
        <form onSubmit={(event) => void send(event)} className="mt-4 shrink-0">
          {!signedIn && (text || problem) && (
            <label className="mb-3 flex items-center gap-3 text-small">
              Your name
              <input
                value={name}
                maxLength={60}
                autoComplete="name"
                onChange={(event) => setTyped(event.target.value)}
                className="h-10 min-w-0 flex-1 rounded-control bg-canvas px-3 text-base ring-1 ring-inset ring-control-line focus:ring-2 focus:ring-text focus:outline-none sm:text-body"
              />
            </label>
          )}
          <div className="rounded-panel bg-canvas p-2 ring-1 ring-inset ring-control-line focus-within:ring-text">
            <label className="block">
              <span className="block px-2 pt-1 text-small text-text-2">
                Comment at <span className="font-mono text-text tabular-nums">{clock(at * 1000)}</span>
              </span>
              <textarea
                rows={2}
                maxLength={2000}
                value={text}
                placeholder="What do you see?"
                onChange={(event) => {
                  const next = event.target.value;
                  if (next && !text) onWrite();
                  setText(next);
                  setFrom(next ? (from ?? second) : undefined);
                }}
                onKeyDown={(event) => {
                  // Enter also picks a word in some languages' keyboards.
                  if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) void send(event);
                }}
                className="field-sizing-content block max-h-40 min-h-14 w-full resize-none bg-transparent px-2 py-1.5 text-base outline-none placeholder:text-text-3 sm:text-body"
              />
            </label>
            <div className="flex items-center justify-between gap-2">
              <div role="group" aria-label={`React at ${clock(at * 1000)}`} className="flex min-w-0">
                {Object.entries(REACTIONS).map(([emoji, label]) => (
                  <button
                    key={emoji}
                    type="button"
                    aria-label={label}
                    title={label}
                    aria-disabled={busy}
                    onClick={() => void add("reaction", emoji)}
                    className="press grid size-9 place-items-center rounded-control text-lg hover:bg-raised pointer-coarse:size-11"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
              <Button type="submit" variant={text.trim() ? "primary" : "secondary"} aria-disabled={busy || !text.trim()}>
                Comment
              </Button>
            </div>
          </div>
        </form>
      )}
    </div>
  );
}
