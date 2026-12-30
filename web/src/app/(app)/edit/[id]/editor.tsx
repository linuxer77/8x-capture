"use client";

import { Pause, Play, Redo2, Undo2 } from "lucide-react";
import { type PointerEvent, type ReactNode, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { Button } from "@/components/button";
import { startDrag } from "@/lib/drag";
import type { BookmarkLabel, Edits, Mask } from "@/lib/edits";
import { clock } from "@/lib/format";
import { pageKey } from "@/lib/keys";
import { makePainter, masksAt, outputSize } from "@/lib/paint";
import type { LocalRecording } from "@/lib/recorder/store";
import { editAgain, useSharing } from "@/lib/share/session";
import { CameraBox, MaskBox } from "./boxes";
import { Panel } from "./panel";
import { PrivateDetails } from "./private-details";
import { Tracks } from "./tracks";
import { useEdits } from "./use-edits";
import { useFind } from "./use-find";

type EditorProps = { recording: LocalRecording; screen: string; camera?: string };

export function Editor({ recording, screen, camera }: EditorProps) {
  const duration = recording.durationMs / 1000;
  const { edits, unsaved, preview, commit, undo, redo } = useEdits(recording);
  const [selected, setSelected] = useState<string>();
  const [time, setTime] = useState(edits.start);
  const [playing, setPlaying] = useState(false);
  const [size, setSize] = useState<{ width: number; height: number }>();
  const [failed, setFailed] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const face = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const picture = useRef<HTMLDivElement>(null);
  const [paint] = useState(() => (typeof OffscreenCanvas === "undefined" ? undefined : makePainter()));
  const names = useMemo(() => nameMasks(edits.masks), [edits.masks]);

  const sharing = useSharing(recording.id);
  const busy = sharing?.phase === "preparing" || sharing?.phase === "uploading";
  const shared = sharing?.phase === "ready" || !!recording.shared?.ready;
  const locked = busy || shared;
  const { finding, start, cancel, close } = useFind(recording, edits, commit, locked);
  const active = new Set(masksAt(edits, time).map(({ id }) => id));

  /** The same drawing the finished video gets. */
  function draw() {
    const [main, small] = [video.current, face.current];
    const paper = canvas.current?.getContext("2d", { alpha: false });
    if (!paint || !main || !paper || main.readyState < 2) return;
    const person =
      small && small.readyState >= 2
        ? { source: small, width: small.videoWidth, height: small.videoHeight }
        : undefined;
    paint(paper, edits, main.currentTime, main, person);
  }
  const redraw = useEffectEvent(draw);

  // The camera is its own video, so it's kept in step with the screen.
  function matchCamera(force = false) {
    const [main, small] = [video.current, face.current];
    if (!main || !small) return;
    const target = Math.max(0, main.currentTime - recording.cameraDelayMs / 1000);
    if (force || Math.abs(small.currentTime - target) > 0.15) small.currentTime = target;
    if (main.paused === small.paused) return;
    if (main.paused) small.pause();
    else small.play().catch(() => {});
  }

  const follow = useEffectEvent(() => {
    const main = video.current;
    if (!main) return;
    if (main.currentTime >= edits.end) {
      main.pause();
      return seek(edits.end);
    }
    setTime(main.currentTime);
    draw();
  });
  useEffect(() => {
    if (!playing) return;
    let next = 0;
    const loop = () => {
      follow();
      next = requestAnimationFrame(loop);
    };
    next = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(next);
  }, [playing]);
  useEffect(() => redraw(), [edits, size]);

  function seek(to: number) {
    const main = video.current;
    if (!main) return;
    const next = Math.min(Math.max(to, 0), duration);
    main.currentTime = next;
    setTime(next);
  }

  function toggle() {
    const main = video.current;
    if (!main) return;
    if (!main.paused) return main.pause();
    if (main.currentTime >= edits.end - 0.1 || main.currentTime < edits.start) seek(edits.start);
    main.play().catch(() => {});
  }

  function gesture(event: PointerEvent<HTMLElement>, change: (dx: number, dy: number) => Edits) {
    const box = picture.current!.getBoundingClientRect();
    let last: Edits | undefined;
    startDrag(
      event,
      (dx, dy) => {
        last = change(dx / box.width, dy / box.height);
        preview(last);
      },
      (moved) => (moved && last ? commit(last) : preview(undefined)),
    );
  }

  function select(id: string) {
    if (id === selected) return;
    setSelected(id);
    const mask = edits.masks.find((mask) => mask.id === id);
    // Otherwise its box would be over a picture it has nothing to do with.
    if (mask && !active.has(id)) {
      video.current?.pause();
      seek(mask.start);
    }
  }

  function addMask(kind: "blur" | "highlight") {
    video.current?.pause();
    const from = Math.min(time, edits.end - 0.5);
    const mask: Mask = {
      ...{ id: crypto.randomUUID(), kind, x: 0.35, y: 0.42, width: 0.3, height: 0.16 },
      start: kind === "blur" ? edits.start : Math.max(edits.start, from),
      // Something private is hidden all the way through unless they say otherwise.
      end: kind === "blur" ? edits.end : Math.min(edits.end, from + 3),
    };
    commit({ ...edits, masks: [...edits.masks, mask] });
    setSelected(mask.id);
  }

  function addBookmark(label: BookmarkLabel) {
    const bookmark = { id: crypto.randomUUID(), at: Math.round(time * 10) / 10, label, note: "" };
    commit({ ...edits, bookmarks: [...edits.bookmarks, bookmark] });
    setSelected(bookmark.id);
  }

  function remove(id: string) {
    commit({
      ...edits,
      masks: edits.masks.filter((mask) => mask.id !== id),
      bookmarks: edits.bookmarks.filter((bookmark) => bookmark.id !== id),
      drawings: edits.drawings.filter((drawing) => drawing.id !== id),
    });
    setSelected(undefined);
  }

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if ((event.ctrlKey || event.metaKey) && !locked && !(event.target as HTMLElement).closest("input, textarea")) {
      const key = event.key.toLowerCase();
      const act = key === "y" || (key === "z" && event.shiftKey) ? redo : key === "z" ? undo : undefined;
      if (!act) return;
      event.preventDefault();
      return act();
    }
    const key = pageKey(event);
    const label = ({ b: "bug", c: "change", d: "decision" } as const)[key ?? ""];
    if (key === " " || key === "k") toggle();
    else if (key === "arrowleft") seek(time - (event.shiftKey ? 5 : 1));
    else if (key === "arrowright") seek(time + (event.shiftKey ? 5 : 1));
    else if (locked) return;
    else if (label) addBookmark(label);
    else if (key === "escape") setSelected(undefined);
    else if ((key === "delete" || key === "backspace") && selected) remove(selected);
    else return;
    event.preventDefault();
  });
  useEffect(() => {
    const listener = (event: KeyboardEvent) => onKey(event);
    document.addEventListener("keydown", listener);
    return () => document.removeEventListener("keydown", listener);
  }, []);

  if (failed) {
    return (
      <p role="alert" className="rounded-video bg-surface p-8 text-danger ring-1 ring-line">
        This video can’t be played here. The recording is still on this computer. Reload the page to try again.
      </p>
    );
  }

  const ratio = size ? size.width / size.height : 16 / 9;
  return (
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_16.25rem]">
        <section aria-label="Video" className="min-w-0">
          <div
            ref={picture}
            style={{ aspectRatio: ratio, maxWidth: `max(17.5rem, calc(60dvh * ${ratio}))` }}
            className="relative mx-auto w-full"
          >
            <div className="absolute inset-0 overflow-hidden rounded-video bg-black ring-1 ring-line">
              <video
                ref={video}
                src={screen}
                playsInline
                preload="auto"
                onLoadedMetadata={(event) => {
                  const { videoWidth, videoHeight } = event.currentTarget;
                  setSize(outputSize(videoWidth, videoHeight));
                  event.currentTarget.currentTime = time;
                }}
                onLoadedData={draw}
                onSeeked={(event) => {
                  // Media keys can move it too.
                  setTime(event.currentTarget.currentTime);
                  matchCamera(true);
                  draw();
                }}
                onPlay={() => {
                  setPlaying(true);
                  matchCamera();
                }}
                onPause={() => {
                  setPlaying(false);
                  matchCamera();
                }}
                onTimeUpdate={() => matchCamera()}
                onError={() => setFailed(true)}
                className="absolute inset-0 size-full"
              />
              {camera && (
                <video
                  ref={face}
                  src={camera}
                  muted
                  playsInline
                  preload="auto"
                  aria-hidden
                  onLoadedData={draw}
                  onSeeked={draw}
                  className="pointer-events-none absolute size-px opacity-0"
                />
              )}
              <canvas
                ref={canvas}
                width={size?.width}
                height={size?.height}
                role="img"
                aria-label="The video with your changes"
                onClick={() => (selected ? setSelected(undefined) : toggle())}
                className="absolute inset-0 size-full"
              />
            </div>
            {size && !locked && (
              <>
                {edits.masks.map(
                  (mask) =>
                    (active.has(mask.id) || selected === mask.id) && (
                      <MaskBox
                        key={mask.id}
                        mask={mask}
                        name={names.get(mask.id)!}
                        size={size}
                        selected={selected === mask.id}
                        active={active.has(mask.id)}
                        onSelect={() => select(mask.id)}
                        gesture={gesture}
                        replace={(next) => ({
                          ...edits,
                          masks: edits.masks.map((other) => (other.id === next.id ? next : other)),
                        })}
                        commit={commit}
                      />
                    ),
                )}
                {camera && edits.camera.shown && (
                  <CameraBox
                    camera={edits.camera}
                    size={size}
                    gesture={gesture}
                    replace={(next) => ({ ...edits, camera: next })}
                    commit={commit}
                  />
                )}
              </>
            )}
          </div>
          <div className="mt-2 flex items-center gap-1">
            <IconButton label={playing ? "Pause" : "Play"} onClick={toggle}>
              {playing ? <Pause aria-hidden size={20} strokeWidth={1.5} /> : <Play aria-hidden size={20} strokeWidth={1.5} />}
            </IconButton>
            <span className="mr-auto font-mono text-small tabular-nums">
              {clock(time * 1000)} <span className="text-text-2">/ {clock(duration * 1000)}</span>
            </span>
            {!locked && (
              <>
                <IconButton label="Undo" onClick={undo}>
                  <Undo2 aria-hidden size={20} strokeWidth={1.5} />
                </IconButton>
                <IconButton label="Redo" onClick={redo}>
                  <Redo2 aria-hidden size={20} strokeWidth={1.5} />
                </IconButton>
              </>
            )}
          </div>
          {unsaved && (
            <p role="alert" className="mt-2 text-small text-danger">
              Your last change couldn’t be saved on this computer. It’ll be lost if you close this page. Free up some
              space, then make another change.
            </p>
          )}
        </section>

        <div className="min-w-0 lg:col-span-2 lg:row-start-2">
          <Tracks
            edits={edits}
            duration={duration}
            time={time}
            names={names}
            selected={selected}
            locked={locked}
            onSelect={select}
            onSeek={(to) => {
              video.current?.pause();
              seek(to);
            }}
            preview={preview}
            commit={commit}
          />
        </div>
        <div className="lg:col-start-2 lg:row-start-1">
          {locked ? (
            <aside aria-label="Edit" className="text-text-2">
              {busy ? (
                <p>You can’t change the video while it’s being prepared or uploaded. Cancel to go back to editing.</p>
              ) : (
                <>
                  <p>This is what you shared. You can change it and share it again as a new video, with a new link.</p>
                  <Button className="mt-4" onClick={() => void editAgain(recording.id)}>
                    Edit again
                  </Button>
                </>
              )}
            </aside>
          ) : (
            <Panel
              edits={edits}
              duration={duration}
              hasCamera={!!camera}
              names={names}
              selected={selected}
              privateDetails={
                <PrivateDetails
                  finding={finding}
                  edits={edits}
                  onStart={start}
                  onCancel={cancel}
                  onClose={close}
                  onSeek={(to) => {
                    video.current?.pause();
                    setSelected(undefined);
                    seek(to);
                  }}
                  commit={commit}
                />
              }
              onAddMask={addMask}
              onAddBookmark={addBookmark}
              onSeek={seek}
              onRemove={remove}
              commit={commit}
            />
          )}
        </div>
      </div>
  );
}

/** "Hide 1", "Hide 2, part 1", "Highlight 1". */
function nameMasks(masks: Mask[]) {
  let [hidden, bright] = [0, 0];
  return new Map(
    [...Map.groupBy(masks, ({ id, group }) => group ?? id).values()].flatMap((group) => {
      const name = group[0].kind === "highlight" ? `Highlight ${++bright}` : `Hide ${++hidden}`;
      return group.map(({ id }, at) => [id, group.length > 1 ? `${name}, part ${at + 1}` : name] as const);
    }),
  );
}

function IconButton({ label, onClick, children }: { label: string; onClick?: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      aria-label={label}
      title={label}
      className="press grid size-11 shrink-0 place-items-center rounded-control hover:bg-raised disabled:opacity-40 disabled:hover:bg-transparent"
    >
      {children}
    </button>
  );
}
