"use client";

import { Trash2 } from "lucide-react";
import { type FormEvent, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/button";
import { LocalTime } from "@/components/local-time";
import { Toggle } from "@/components/toggle";
import { api, type Comment, type Comments as CommentsData } from "@/lib/api";
import { clock } from "@/lib/format";
import { Moment } from "./moment";
import { area } from "./transcript";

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
  onChanged: () => Promise<void>;
};

export function Comments({ shareId, videoId, signedIn, data, second, onSeek, onChanged }: CommentsProps) {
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
    if (data) await onChanged();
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

  async function turn(on: boolean) {
    if (!videoId) return;
    const { data, error } = await api
      .PATCH("/v1/videos/{id}", { params: { path: { id: videoId } }, body: { comments_on: on } })
      .catch(() => ({ data: undefined, error: undefined }));
    setProblem(data ? undefined : (error?.message ?? NO_CONNECTION));
    await onChanged();
  }

  return (
    <div className="max-w-[70ch]">
      {data.on ? (
        <form onSubmit={(event) => void send(event)}>
          {!signedIn && (
            <label className="mb-3 block">
              <span className="mb-2 block text-small">Your name</span>
              <input
                value={name}
                maxLength={60}
                autoComplete="name"
                onChange={(event) => setTyped(event.target.value)}
                className={`${area} h-11 max-w-60`}
              />
            </label>
          )}
          <label className="block">
            <span className="mb-2 block text-small">
              Comment at <span className="font-mono tabular-nums">{clock(at * 1000)}</span>
            </span>
            <textarea
              rows={2}
              maxLength={2000}
              value={text}
              onChange={(event) => {
                const next = event.target.value;
                setText(next);
                setFrom(next ? (from ?? second) : undefined);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) void send(event);
              }}
              className={`${area} field-sizing-content min-h-16 py-2`}
            />
          </label>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <div role="group" aria-label={`React at ${clock(at * 1000)}`} className="-ml-2 flex">
              {Object.entries(REACTIONS).map(([emoji, label]) => (
                <button
                  key={emoji}
                  type="button"
                  aria-label={label}
                  title={label}
                  aria-disabled={busy}
                  onClick={() => void add("reaction", emoji)}
                  className="press grid size-10 place-items-center rounded-control text-lg hover:bg-raised pointer-coarse:size-11"
                >
                  {emoji}
                </button>
              ))}
            </div>
            <Button type="submit" variant="glass" aria-disabled={busy || !text.trim()}>
              Comment
            </Button>
          </div>
        </form>
      ) : (
        <p className="text-text-2">Comments are off. Only you can see this tab.</p>
      )}
      {problem && (
        <p role="alert" className="mt-3 text-danger">
          {problem}
        </p>
      )}
      {data.comments.length > 0 && (
        <ul className="mt-6 divide-y divide-line border-t border-line">
          {data.comments.map((comment) => (
            <li key={comment.id} className="group flex items-start gap-4 py-3">
              <Moment ms={comment.at_ms} onSeek={onSeek} />
              <div className="min-w-0 flex-1">
                <p className="text-small text-text-2">
                  <span className="wrap-anywhere text-text">{comment.author ?? "A guest"}</span>
                  {comment.by_owner && ", owner"}, <LocalTime at={comment.created_at} />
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
                  <Trash2 aria-hidden size={16} strokeWidth={1.5} />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {videoId && (
        <label className="mt-6 flex w-fit items-center gap-3">
          <Toggle checked={data.on} onChange={(on) => void turn(on)} />
          Allow comments
        </label>
      )}
    </div>
  );
}
