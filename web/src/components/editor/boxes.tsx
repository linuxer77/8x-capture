"use client";

import type { KeyboardEvent, PointerEvent } from "react";
import { type Camera, type Edits, type Mask, SMALLEST } from "@/lib/edits";
import { faceBox } from "@/lib/paint";

/** Starts a change that follows the pointer. The change gets the distance as a share of the picture. */
export type Gesture = (event: PointerEvent<HTMLElement>, change: (dx: number, dy: number) => Edits) => void;

const between = (value: number, least: number, most: number) => Math.min(Math.max(value, least), most);
const share = (value: number) => `${value * 100}%`;
const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/** One pixel of the finished video, or ten with Shift. */
function step(event: KeyboardEvent, size: Size): [number, number] | undefined {
  const arrow = ARROWS[event.key];
  if (!arrow || event.ctrlKey || event.metaKey || event.altKey) return;
  event.preventDefault();
  const pixels = event.shiftKey ? 10 : 1;
  return [(arrow[0] * pixels) / size.width, (arrow[1] * pixels) / size.height];
}

type Size = { width: number; height: number };

const corners = [
  { name: "top left", left: true, top: true, place: "-top-1.5 -left-1.5 cursor-nwse-resize" },
  { name: "top right", left: false, top: true, place: "-top-1.5 -right-1.5 cursor-nesw-resize" },
  { name: "bottom left", left: true, top: false, place: "-bottom-1.5 -left-1.5 cursor-nesw-resize" },
  { name: "bottom right", left: false, top: false, place: "-right-1.5 -bottom-1.5 cursor-nwse-resize" },
];

function moved(mask: Mask, dx: number, dy: number): Mask {
  return {
    ...mask,
    x: between(mask.x + dx, 0, 1 - mask.width),
    y: between(mask.y + dy, 0, 1 - mask.height),
  };
}

function resized(mask: Mask, corner: (typeof corners)[number], dx: number, dy: number): Mask {
  const [right, bottom] = [mask.x + mask.width, mask.y + mask.height];
  const x = corner.left ? between(mask.x + dx, 0, right - SMALLEST) : mask.x;
  const y = corner.top ? between(mask.y + dy, 0, bottom - SMALLEST) : mask.y;
  return {
    ...mask,
    x,
    y,
    width: (corner.left ? right : between(right + dx, x + SMALLEST, 1)) - x,
    height: (corner.top ? bottom : between(bottom + dy, y + SMALLEST, 1)) - y,
  };
}

type MaskBoxProps = {
  mask: Mask;
  name: string;
  size: Size;
  selected: boolean;
  /** False while the playhead is outside the mask's time. */
  active: boolean;
  onSelect: () => void;
  gesture: Gesture;
  replace: (mask: Mask) => Edits;
  commit: (edits: Edits) => void;
};

export function MaskBox({ mask, name, size, selected, active, onSelect, gesture, replace, commit }: MaskBoxProps) {
  return (
    <div
      data-mask={mask.id}
      className="absolute"
      style={{ left: share(mask.x), top: share(mask.y), width: share(mask.width), height: share(mask.height) }}
    >
      <button
        type="button"
        data-arrows
        aria-label={`${name}. Move with the arrow keys`}
        aria-pressed={selected}
        onFocus={onSelect}
        onPointerDown={(event) => {
          onSelect();
          gesture(event, (dx, dy) => replace(moved(mask, dx, dy)));
        }}
        onKeyDown={(event) => {
          const by = step(event, size);
          if (by) commit(replace(moved(mask, ...by)));
        }}
        className={`absolute inset-0 cursor-move touch-none shadow-[0_0_0_1px_rgb(0_0_0/0.6)] outline-white -outline-offset-1 ${
          selected ? `outline-2 ${active ? "" : "outline-dashed"}` : "outline-1 hover:outline-2"
        }`}
      />
      {selected &&
        corners.map((corner) => (
          <button
            key={corner.name}
            type="button"
            data-arrows
            aria-label={`${name}, ${corner.name} corner. Resize with the arrow keys`}
            onPointerDown={(event) => gesture(event, (dx, dy) => replace(resized(mask, corner, dx, dy)))}
            onKeyDown={(event) => {
              const by = step(event, size);
              if (by) commit(replace(resized(mask, corner, ...by)));
            }}
            className={`absolute size-3 touch-none rounded-full bg-white shadow-[0_0_0_1px_rgb(0_0_0/0.6)] before:absolute before:-inset-2 pointer-coarse:before:-inset-4 ${corner.place}`}
          />
        ))}
    </div>
  );
}

type CameraBoxProps = {
  camera: Camera;
  size: Size;
  gesture: Gesture;
  replace: (camera: Camera) => Edits;
  commit: (edits: Edits) => void;
};

export function CameraBox({ camera, size, gesture, replace, commit }: CameraBoxProps) {
  const { side, left, top, roomX, roomY } = faceBox(camera, size.width, size.height);
  const move = (dx: number, dy: number) =>
    replace({
      ...camera,
      x: roomX > 0 ? between(camera.x + (dx * size.width) / roomX, 0, 1) : 0,
      y: roomY > 0 ? between(camera.y + (dy * size.height) / roomY, 0, 1) : 0,
    });
  return (
    <button
      type="button"
      data-camera
      data-arrows
      aria-label="Camera. Move with the arrow keys"
      onPointerDown={(event) => gesture(event, move)}
      onKeyDown={(event) => {
        const by = step(event, size);
        if (by) commit(move(...by));
      }}
      style={{ left: share(left / size.width), top: share(top / size.height), width: share(side / size.width) }}
      className="absolute aspect-square cursor-move touch-none rounded-full outline-offset-2 hover:outline-2 hover:outline-white"
    />
  );
}
