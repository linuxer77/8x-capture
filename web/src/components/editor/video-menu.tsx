"use client";

import { Menu, MenuContent, MenuContextTrigger, MenuItem, MenuSeparator, MenuShortcut } from "@ui-sdk/react/menu";
import { ArrowLineLeftIcon, ArrowLineRightIcon, ClockIcon, CopyIcon, EyeSlashIcon, FlashlightIcon, PauseIcon, PencilSimpleIcon, PlayIcon, SquareIcon, TrashIcon, VideoCameraIcon, VideoCameraSlashIcon } from "@phosphor-icons/react/ssr";
import { type ReactNode, type SyntheticEvent, useState } from "react";
import { BookmarkMark, bookmarkLabels } from "@/components/bookmark-mark";
import { item, menu } from "@/components/menu";
import { type BookmarkLabel, type Edits, type Mask, SHORTEST } from "@/lib/edits";

export type Spot = { x: number; y: number };

/** What was under the pointer. */
type Target = { spot: Spot; mask?: string; camera: boolean };

type VideoMenuProps = {
  edits: Edits;
  duration: number;
  time: number;
  playing: boolean;
  hasCamera: boolean;
  /** Being uploaded, or already shared: it can be played and copied, not changed. */
  locked: boolean;
  onPlay: () => void;
  onPause: () => void;
  onAddMask: (kind: "blur" | "highlight", spot: Spot) => void;
  onDraw: () => void;
  onAddBookmark: (label: BookmarkLabel) => void;
  onRemove: (id: string) => void;
  onCopy: () => void;
  commit: (edits: Edits) => void;
  children: ReactNode;
};

const KEYS = { bug: "B", change: "C", decision: "D" };
const icon = { "aria-hidden": true, size: 16, className: "shrink-0" };
const line = <MenuSeparator className="mx-2 my-1 h-px bg-line-strong" />;

/** The menu for a right-click or a long press on the video: about the box or camera there, or about that spot. */
export function VideoMenu({ children, ...props }: VideoMenuProps) {
  const [target, setTarget] = useState<Target>({ spot: { x: 0.5, y: 0.5 }, camera: false });

  function aim(event: SyntheticEvent<HTMLElement>, point?: { clientX: number; clientY: number }) {
    const box = event.currentTarget.getBoundingClientRect();
    const under = event.target as HTMLElement;
    setTarget({
      // Opened with the keyboard, there's no pointer to go by.
      spot: point
        ? { x: (point.clientX - box.left) / box.width, y: (point.clientY - box.top) / box.height }
        : { x: 0.5, y: 0.5 },
      mask: under.closest<HTMLElement>("[data-mask]")?.dataset.mask,
      camera: !!under.closest("[data-camera]"),
    });
  }

  return (
    <Menu
      onOpenChange={(open) => {
        // What was clicked shouldn't change while the menu is read.
        if (open) props.onPause();
      }}
    >
      <MenuContextTrigger
        className="absolute inset-0"
        onPointerDownCapture={(event) => {
          if (event.button === 2 || event.ctrlKey || event.pointerType !== "mouse") aim(event, event);
        }}
        onKeyDownCapture={(event) => {
          if (event.key === "ContextMenu" || (event.key === "F10" && event.shiftKey)) aim(event);
        }}
      >
        {children}
      </MenuContextTrigger>
      <MenuContent aria-label="Video" className={`${menu} min-w-56`}>
        <Items {...props} target={target} />
      </MenuContent>
    </Menu>
  );
}

function Items(props: Omit<VideoMenuProps, "children"> & { target: Target }) {
  const { edits, target, time, duration, locked, commit } = props;
  const mask = locked ? undefined : edits.masks.find(({ id }) => id === target.mask);
  if (mask) return <MaskItems {...props} mask={mask} />;

  const setCamera = (shown: boolean) => commit({ ...edits, camera: { ...edits.camera, shown } });
  if (!locked && target.camera) {
    return (
      <Item icon={<VideoCameraSlashIcon {...icon} />} onSelect={() => setCamera(false)}>
        Hide my camera
      </Item>
    );
  }
  return (
    <>
      {!locked && (
        <>
          <Item icon={<EyeSlashIcon {...icon} />} onSelect={() => props.onAddMask("blur", target.spot)}>
            Hide this spot
          </Item>
          <Item icon={<FlashlightIcon {...icon} />} onSelect={() => props.onAddMask("highlight", target.spot)}>
            Highlight this spot
          </Item>
          <Item icon={<PencilSimpleIcon {...icon} />} onSelect={props.onDraw}>
            Draw on this frame
          </Item>
          {line}
          {(Object.keys(KEYS) as BookmarkLabel[]).map((label) => (
            <Item
              key={label}
              icon={<BookmarkMark label={label} />}
              shortcut={KEYS[label]}
              onSelect={() => props.onAddBookmark(label)}
            >
              Mark as {bookmarkLabels[label].toLowerCase()}
            </Item>
          ))}
          {line}
          <Item
            icon={<ArrowLineLeftIcon {...icon} />}
            disabled={time > edits.end - SHORTEST}
            onSelect={() => commit({ ...edits, start: time })}
          >
            Start the video here
          </Item>
          <Item
            icon={<ArrowLineRightIcon {...icon} />}
            disabled={time < edits.start + SHORTEST || time >= duration}
            onSelect={() => commit({ ...edits, end: time })}
          >
            End the video here
          </Item>
          {props.hasCamera && !edits.camera.shown && (
            <Item icon={<VideoCameraIcon {...icon} />} onSelect={() => setCamera(true)}>
              Show my camera
            </Item>
          )}
          {line}
        </>
      )}
      <Item
        icon={props.playing ? <PauseIcon {...icon} /> : <PlayIcon {...icon} />}
        shortcut="Space"
        onSelect={props.playing ? props.onPause : props.onPlay}
      >
        {props.playing ? "Pause" : "Play"}
      </Item>
      <Item icon={<CopyIcon {...icon} />} onSelect={props.onCopy}>
        Copy this frame
      </Item>
    </>
  );
}

function MaskItems({ mask, edits, commit, onRemove }: Pick<VideoMenuProps, "edits" | "commit" | "onRemove"> & { mask: Mask }) {
  const change = (next: Partial<Mask>) =>
    commit({ ...edits, masks: edits.masks.map((other) => (other.id === mask.id ? { ...other, ...next } : other)) });
  const whole = mask.start <= edits.start && mask.end >= edits.end;
  return (
    <>
      {mask.kind === "blur" && (
        <Item icon={<SquareIcon {...icon} weight="fill" />} onSelect={() => change({ kind: "box" })}>
          Use a solid box
        </Item>
      )}
      {mask.kind === "box" && (
        <Item icon={<EyeSlashIcon {...icon} />} onSelect={() => change({ kind: "blur" })}>
          Use blur
        </Item>
      )}
      <Item
        icon={<ClockIcon {...icon} />}
        disabled={whole}
        onSelect={() => change({ start: edits.start, end: edits.end })}
      >
        Keep it for the whole video
      </Item>
      {line}
      <Item icon={<TrashIcon {...icon} />} shortcut="Del" danger onSelect={() => onRemove(mask.id)}>
        Remove
      </Item>
    </>
  );
}

type ItemProps = {
  icon: ReactNode;
  shortcut?: string;
  disabled?: boolean;
  danger?: boolean;
  onSelect: () => void;
  children: ReactNode;
};

function Item({ icon, shortcut, disabled, danger, onSelect, children }: ItemProps) {
  return (
    <MenuItem
      disabled={disabled}
      onSelect={onSelect}
      className={`${item} data-disabled:opacity-40 ${danger ? "text-danger" : ""}`}
    >
      {icon}
      <span className="flex-1">{children}</span>
      {shortcut && <MenuShortcut className="pl-6 font-mono text-small text-text-2">{shortcut}</MenuShortcut>}
    </MenuItem>
  );
}
