"use client";

import { ArrowUUpLeftIcon, ArrowUUpRightIcon, PauseIcon, PlayIcon } from "@phosphor-icons/react/ssr";
import { type PointerEvent, type ReactNode, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { Button } from "@/components/button";
import { startDrag } from "@/lib/drag";
import { type BookmarkLabel, type Drawing, type Edits, type Mask, pictureTime, SHORTEST } from "@/lib/edits";
import { clock } from "@/lib/format";
import { pageKey } from "@/lib/keys";
import { drawingsAt, makePainter, masksAt, outputSize } from "@/lib/paint";
import type { LocalRecording } from "@/lib/recorder/store";
import { editAgain, useSharing } from "@/lib/share/session";
import { CameraBox, MaskBox } from "./boxes";
import { drawingNames, DrawTools, firstInk, type Ink } from "./draw-tools";
import { Panel } from "./panel";
import { PrivateDetails } from "./private-details";
import { Tracks } from "./tracks";
import { useEdits } from "./use-edits";
import { useFind } from "./use-find";
import { useStills } from "./use-stills";
import { type Spot, VideoMenu } from "./video-menu";

type EditorProps = {
  recording: LocalRecording;
  screen: string;
  camera?: string;
  /** Shown last, with the edits as they are now. */
  finish?: (edits: Edits) => ReactNode;
};

export function Editor({ recording, screen, camera, finish }: EditorProps) {
  const root = useRef<HTMLDivElement>(null);
  const duration = recording.durationMs / 1000;
  const { edits, unsaved, preview, commit, undo, redo } = useEdits(recording);
  const [selected, setSelected] = useState<string>();
  /** Set while someone draws on the picture. */
  const [ink, setInk] = useState<Ink>();
  const [time, setTime] = useState(edits.start);
  const [playing, setPlaying] = useState(false);
  const [size, setSize] = useState<{ width: number; height: number }>();
  const [failed, setFailed] = useState(false);
  const [copied, setCopied] = useState<"done" | "failed">();
  const video = useRef<HTMLVideoElement>(null);
  const face = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const picture = useRef<HTMLDivElement>(null);
  const lastInk = useRef(firstInk);
  const [paint] = useState(() => (typeof OffscreenCanvas === "undefined" ? undefined : makePainter()));
  const stills = useStills(screen, edits.freezes);
  const names = useMemo(() => new Map([...nameMasks(edits.masks), ...nameDrawings(edits.drawings)]), [edits.masks, edits.drawings]);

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
    const at = main.currentTime;
    const held = pictureTime(edits, at);
    const shown = held === at ? main : stills.get(held);
    if (shown) paint(paper, edits, at, shown, person);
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
  useEffect(() => redraw(), [edits, size, stills]);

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
    const drawing = edits.drawings.find((drawing) => drawing.id === id);
    if (drawing && !drawingsAt([drawing], time).length) {
      video.current?.pause();
      seek(drawing.points[0][2] + 0.05);
    }
  }

  function addMask(kind: "blur" | "highlight", spot: Spot = { x: 0.5, y: 0.5 }) {
    video.current?.pause();
    const from = Math.min(time, edits.end - 0.5);
    const [width, height] = [0.3, 0.16];
    const mask: Mask = {
      ...{ id: crypto.randomUUID(), kind, width, height },
      // Around the spot, and never over the edge.
      x: Math.min(Math.max(spot.x - width / 2, 0), 1 - width),
      y: Math.min(Math.max(spot.y - height / 2, 0), 1 - height),
      start: kind === "blur" ? edits.start : Math.max(edits.start, from),
      // Something private is hidden all the way through unless they say otherwise.
      end: kind === "blur" ? edits.end : Math.min(edits.end, from + 3),
    };
    commit({ ...edits, masks: [...edits.masks, mask] });
    setSelected(mask.id);
  }

  function startDrawing() {
    video.current?.pause();
    setSelected(undefined);
    // A drawing outside the part that's kept would never be seen.
    if (time < edits.start || time > edits.end - SHORTEST) seek(Math.max(edits.start, Math.min(time, edits.end - SHORTEST)));
    setInk((now) => now ?? lastInk.current);
  }

  function stroke(event: PointerEvent<HTMLElement>, { tool, color }: Ink) {
    video.current?.pause();
    const box = event.currentTarget.getBoundingClientRect();
    const [x, y] = [(event.clientX - box.left) / box.width, (event.clientY - box.top) / box.height];
    const inside = (value: number) => Math.min(Math.max(value, 0), 1);
    const id = crypto.randomUUID();
    let points: Drawing["points"] = [[x, y, time]];
    gesture(event, (dx, dy) => {
      const to: Drawing["points"][number] = [inside(x + dx), inside(y + dy), time];
      points = tool === "pen" ? [...points, to] : [points[0], to];
      const end = Math.min(edits.end, time + DRAWN_FOR);
      return { ...edits, drawings: [...edits.drawings, { id, tool, color, points, end }] };
    });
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

  /** With everything that's hidden still hidden. */
  async function copyFrame() {
    setCopied(undefined);
    const picture = new Promise<Blob>((resolve, reject) => {
      canvas.current!.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("No picture"))), "image/png");
    });
    try {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": picture })]);
      setCopied("done");
    } catch {
      setCopied("failed");
    }
  }
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(undefined), 4000);
    return () => clearTimeout(timer);
  }, [copied]);

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    // A sample shares its page with other things, so it only takes keys meant for it.
    if (recording.sample && !root.current?.contains(event.target as Node)) return;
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
    else if (key === "escape") {
      setInk(undefined);
      setSelected(undefined);
    }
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
      <div ref={root} className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_16.25rem] lg:grid-rows-[auto_1fr]">
        <section aria-label="Video" className="min-w-0">
          <div
            ref={picture}
            style={{ aspectRatio: ratio, maxWidth: `max(17.5rem, calc(60dvh * ${ratio}))` }}
            className="relative mx-auto w-full"
          >
            <VideoMenu
              edits={edits}
              duration={duration}
              time={time}
              playing={playing}
              hasCamera={!!camera}
              locked={locked}
              onPlay={toggle}
              onPause={() => video.current?.pause()}
              onAddMask={addMask}
              onDraw={startDrawing}
              onAddBookmark={addBookmark}
              onRemove={remove}
              onCopy={() => void copyFrame()}
              commit={commit}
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
              {ink && !locked && (
                <div
                  role="img"
                  aria-label="Draw on the picture"
                  onPointerDown={(event) => stroke(event, ink)}
                  className="absolute inset-0 cursor-crosshair touch-none rounded-video ring-2 ring-text"
                />
              )}
            </VideoMenu>
          </div>
          <div className="mt-2 flex items-center gap-1">
            {ink && !locked ? (
              <DrawTools
                ink={ink}
                onChange={(change) => {
                  lastInk.current = { ...ink, ...change };
                  setInk(lastInk.current);
                }}
                onDone={() => setInk(undefined)}
              />
            ) : (
              <>
                <IconButton label={playing ? "Pause" : "Play"} onClick={toggle}>
                  {playing ? <PauseIcon aria-hidden size={20} weight="fill" /> : <PlayIcon aria-hidden size={20} weight="fill" />}
                </IconButton>
                <span className="mr-auto font-mono text-small tabular-nums">
                  {clock(time * 1000)} <span className="text-text-2">/ {clock(duration * 1000)}</span>
                </span>
              </>
            )}
            <span role="status" className="px-2 text-small text-text-2">
              {copied === "done" ? "Frame copied" : copied === "failed" ? "Couldn’t copy the frame" : ""}
            </span>
            {!locked && (
              <>
                <IconButton label="Undo" onClick={undo}>
                  <ArrowUUpLeftIcon aria-hidden size={20} />
                </IconButton>
                <IconButton label="Redo" onClick={redo}>
                  <ArrowUUpRightIcon aria-hidden size={20} />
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

        <div className="min-w-0 lg:row-start-2">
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
          {finish && <div className="mt-6">{finish(edits)}</div>}
        </div>
        <div className="lg:col-start-2 lg:row-span-2 lg:row-start-1">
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
              onAddMask={(kind) => {
                setInk(undefined);
                addMask(kind);
              }}
              drawing={!!ink}
              onDraw={() => (ink ? setInk(undefined) : startDrawing())}
              onSelect={select}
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

/** How long a new drawing stays, in seconds. It can be changed on the timeline. */
const DRAWN_FOR = 4;

/** "Arrow 1", "Pen 1", "Arrow 2". */
const nameDrawings = (drawings: Drawing[]) =>
  drawings.map(({ id, tool }, at) => {
    const number = drawings.slice(0, at + 1).filter((other) => other.tool === tool).length;
    return [id, `${drawingNames[tool]} ${number}`] as const;
  });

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
