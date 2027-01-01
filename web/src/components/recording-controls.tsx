"use client";

import { CheckIcon, MicrophoneSlashIcon, PauseIcon, PencilSimpleIcon, PictureInPictureIcon, PlayIcon, SquareIcon } from "@phosphor-icons/react/ssr";
import { type ReactNode, useEffect, useEffectEvent, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { BookmarkMark, bookmarkLabels } from "@/components/bookmark-mark";
import { FrozenPicture, grabPicture } from "@/components/frozen-picture";
import { Level } from "@/components/level";
import type { BookmarkLabel } from "@/lib/edits";
import { clock } from "@/lib/format";
import { pageKey } from "@/lib/keys";
import { CONTROLS, recorder, type Session } from "@/lib/recorder/session";

export type Live = Extract<Session, { elapsedMs: number }>;

function Dot({ live }: { live: Live }) {
  return (
    <span
      aria-hidden
      className={`size-2.5 shrink-0 rounded-full ${live.phase === "paused" ? "ring-2 ring-inset ring-record" : "bg-record"} ${
        live.phase === "recording" ? "recording-pulse" : ""
      }`}
    />
  );
}

export function RecordingState({ live }: { live: Live }) {
  return (
    <span className="flex items-center gap-2 text-small">
      <Dot live={live} />
      {live.phase === "paused" ? "Paused" : live.phase === "saving" ? "Saving…" : "Recording"}
    </span>
  );
}

export function Sound({ live }: { live: Live }) {
  if (live.mic === "none") return <span className="text-small text-text-2">Mic off</span>;
  const problem = micProblems[live.mic];
  if (problem) return <span className="text-small text-warning">{problem}</span>;
  return <Level analyser={live.phase === "recording" ? live.analyser : undefined} />;
}

const marks = [
  { key: "b", label: "bug" },
  { key: "c", label: "change" },
  { key: "d", label: "decision" },
] as const;
/** How long the note stays open while nobody types in it. */
const NOTE_MS = 6_000;
/** Lower than this, there's no room to draw. */
const LEAST_ROOM = 240;
const RESIZE_MS = 600;
const icon = { "aria-hidden": true, size: 16 };

/** The controls in a small window that stays above other apps. */
export function FloatingControls({ session, target }: { session: Session; target: Window }) {
  return createPortal(
    // Some desktops ignore the size we ask for, so this works at whatever it gets.
    <div className="flex h-dvh flex-col overflow-hidden bg-canvas">
      {"elapsedMs" in session ? (
        <Controls live={session} target={target} />
      ) : (
        <p className="m-auto px-3 text-center text-small text-text-2">Choose what to record</p>
      )}
    </div>,
    target.document.body,
  );
}

/** The same controls at the bottom of our own page. */
export function PageControls({ live, keys }: { live: Live; keys: boolean }) {
  return <Controls live={live} target={window} keys={keys} />;
}

type ControlsProps = {
  live: Live;
  target: Window;
  /** Whether B, C and D work while `target` has the focus. */
  keys?: boolean;
};

function Controls({ live, target, keys = true }: ControlsProps) {
  const [noting, setNoting] = useState<Noting>();
  /** Set while someone draws on it. */
  const [frozen, setFrozen] = useState<HTMLCanvasElement>();
  /** Some desktops keep the small window small. Then the picture opens in our tab. */
  const [inTab, setInTab] = useState(false);
  const [freezing, setFreezing] = useState<"now" | "failed">();
  const ending = useRef<ReturnType<typeof setTimeout>>(undefined);
  const onPage = target === window;
  const saving = live.phase === "saving";
  const paused = live.phase === "paused";

  /** The moment is saved at once. The note is extra. */
  function mark(label: BookmarkLabel, typing: boolean) {
    const id = recorder.mark(label);
    if (id) setNoting({ id, label, typing });
  }

  function resize([width, height]: readonly [number, number]) {
    if (onPage) return;
    try {
      target.resizeTo(width + target.outerWidth - target.innerWidth, height + target.outerHeight - target.innerHeight);
    } catch {
      // It stays the size it was, and the picture opens in our tab.
    }
  }

  async function freeze() {
    if (freezing === "now") return;
    setNoting(undefined);
    setFreezing("now");
    try {
      // The picture comes first, so that the larger window is never in it.
      const picture = await grabPicture(live.picture, target.document);
      // The last one may still be ending.
      clearTimeout(ending.current);
      recorder.board()?.unfreeze();
      recorder.board()?.freeze();
      setFrozen(picture);
      setFreezing(undefined);
      resize(CONTROLS.drawing);
      if (!onPage) {
        setTimeout(() => {
          if (target.innerHeight >= LEAST_ROOM) return;
          setInTab(true);
          window.focus();
        }, RESIZE_MS);
      }
    } catch (error) {
      console.error("The picture couldn't be frozen:", error);
      setFreezing("failed");
      setTimeout(() => setFreezing(undefined), 4000);
    }
  }

  function unfreeze() {
    setFrozen(undefined);
    setInTab(false);
    resize(CONTROLS.small);
    // Once the window is small again, so that it isn't seen shrinking.
    ending.current = setTimeout(() => recorder.board()?.unfreeze(), 300);
  }

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.repeat || saving) return;
    const found = marks.find(({ key }) => key === pageKey(event));
    // Marking with a key leaves the keys free for the next one.
    if (found) mark(found.label, false);
  });
  useEffect(() => {
    if (!keys) return;
    const listener = (event: KeyboardEvent) => onKey(event);
    target.document.addEventListener("keydown", listener);
    return () => target.document.removeEventListener("keydown", listener);
  }, [target, keys]);

  const place = onPage
    ? "beside-sidebar pointer-events-none fixed inset-x-0 bottom-0 z-40 max-sm:bottom-16"
    : "contents";
  if (frozen && !saving) {
    const surface = (
      <div className={onPage || inTab ? "fixed inset-0 z-50 flex flex-col bg-canvas" : "contents"}>
        <FrozenPicture picture={frozen} onDone={unfreeze}>
          <Status live={live} />
        </FrozenPicture>
      </div>
    );
    if (!inTab) return surface;
    return (
      <>
        <div className="m-auto flex items-center gap-3 px-3 text-small">
          <span>Your frozen screen is in our tab</span>
          <button
            type="button"
            onClick={() => window.focus()}
            className="press h-8 rounded-control bg-action px-3 text-on-action hover:bg-[#e4e4e6]"
          >
            Go there
          </button>
        </div>
        {createPortal(surface, document.body)}
      </>
    );
  }
  return (
    <div className={place}>
      <div
        role="group"
        aria-label="Recording controls"
        className={`pointer-events-auto flex min-h-13 w-fit max-w-full shrink-0 items-center justify-center gap-0.5 px-2 whitespace-nowrap ${
          onPage ? "floating mx-auto my-4 rounded-[18px] ring-1 ring-line-strong" : "m-auto"
        }`}
      >
        <Status live={live} />
        <Divider />
        {noting && !saving ? (
          <Note key={noting.id} noting={noting} onClose={() => setNoting(undefined)} />
        ) : (
          <>
            <DockButton
              name={paused ? "Resume" : "Pause"}
              disabled={saving}
              onClick={paused ? recorder.resume : recorder.pause}
            >
              {paused ? <PlayIcon {...icon} /> : <PauseIcon {...icon} />}
            </DockButton>
            {marks.map(({ key, label }) => (
              <DockButton
                key={label}
                name={bookmarkLabels[label]}
                hint={keys ? key.toUpperCase() : undefined}
                disabled={saving}
                onClick={() => mark(label, true)}
              >
                <BookmarkMark label={label} />
              </DockButton>
            ))}
            {/* The recording page has its own, with the picture. */}
            {onPage && keys ? null : freezing === "failed" ? (
              <span role="alert" className="px-1 text-small text-warning">
                Couldn’t freeze
              </span>
            ) : (
              <DockButton
                name="Freeze and draw"
                disabled={saving || paused || freezing === "now"}
                onClick={() => void freeze()}
              >
                <PencilSimpleIcon {...icon} />
              </DockButton>
            )}
          </>
        )}
        {onPage && !noting && !recorder.getControls() && "documentPictureInPicture" in window && (
          <DockButton
            name="Keep controls above other apps"
            disabled={saving}
            onClick={() => void recorder.openControls()}
          >
            <PictureInPictureIcon {...icon} />
          </DockButton>
        )}
        <Divider />
        <button
          type="button"
          aria-label="Stop"
          title="Stop"
          disabled={saving}
          onClick={() => {
            if (!onPage) window.focus();
            recorder.stop();
          }}
          className="press grid size-8 shrink-0 place-items-center rounded-full bg-action text-on-action hover:bg-[#e4e4e6] disabled:opacity-60"
        >
          <SquareIcon aria-hidden size={11} weight="fill" />
        </button>
      </div>
    </div>
  );
}

type Noting = {
  id: string;
  label: BookmarkLabel;
  /** Pressed with the pointer, so the field is ready to type in. */
  typing: boolean;
};

/** An optional note about the moment just marked. It's saved as it's typed, and closes by itself if it's ignored. */
function Note({ noting, onClose }: { noting: Noting; onClose: () => void }) {
  const [text, setText] = useState("");
  const [focused, setFocused] = useState(false);
  const busy = focused && !!text;
  const close = useEffectEvent(onClose);
  useEffect(() => {
    if (busy) return;
    const timer = setTimeout(() => close(), NOTE_MS);
    return () => clearTimeout(timer);
  }, [busy]);

  return (
    <form
      className="flex w-56 min-w-0 items-center gap-1"
      onSubmit={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <BookmarkMark label={noting.label} />
      <input
        autoFocus={noting.typing}
        value={text}
        maxLength={500}
        autoComplete="off"
        aria-label={`Note about this ${bookmarkLabels[noting.label].toLowerCase()}`}
        placeholder="Add a note (optional)"
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onChange={(event) => {
          setText(event.target.value);
          recorder.note(noting.id, event.target.value.trim());
        }}
        onKeyDown={(event) => event.key === "Escape" && onClose()}
        className="h-8 min-w-0 flex-1 rounded-control bg-transparent px-2 text-small outline-none placeholder:text-text-2"
      />
      <button
        type="submit"
        aria-label="Done"
        title="Done (Enter)"
        className="press grid size-8 shrink-0 place-items-center rounded-control hover:bg-white/10"
      >
        <CheckIcon {...icon} />
      </button>
    </form>
  );
}

const micProblems: Partial<Record<Live["mic"], string>> = { lost: "Mic disconnected", silent: "No sound from mic" };

/** The time, or for a moment the bookmark that was just made. Always as wide, so nothing beside it moves. */
function Status({ live }: { live: Live }) {
  const problem = micProblems[live.mic];
  return (
    <span className="flex w-16 shrink-0 items-center justify-center gap-1.5 text-small" title={problem}>
      {live.marked ? (
        <CheckIcon aria-hidden size={12} className="shrink-0" />
      ) : problem ? (
        <MicrophoneSlashIcon aria-hidden size={12} className="shrink-0 text-warning" />
      ) : (
        <Dot live={live} />
      )}
      <span className="font-mono tabular-nums">
        {live.marked && <span className="sr-only">Saved </span>}
        {clock(live.marked ? live.marked.at * 1000 : live.elapsedMs)}
      </span>
      <span className="sr-only">
        {live.phase === "saving" ? "Saving…" : live.phase === "paused" ? "Paused" : problem}
      </span>
    </span>
  );
}

function Divider() {
  return <span aria-hidden className="mx-1.5 h-5 w-px shrink-0 bg-line-strong" />;
}

type DockButtonProps = {
  name: string;
  /** A key that does the same. */
  hint?: string;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
};

function DockButton({ name, hint, disabled, onClick, children }: DockButtonProps) {
  return (
    <button
      type="button"
      aria-label={name}
      aria-keyshortcuts={hint}
      title={hint ? `${name} (${hint})` : name}
      disabled={disabled}
      onClick={onClick}
      className="press flex h-8 min-w-8 shrink-0 items-center justify-center rounded-control px-2 text-text hover:bg-white/10 disabled:opacity-40"
    >
      {children}
    </button>
  );
}
