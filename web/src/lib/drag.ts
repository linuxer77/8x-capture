import type { PointerEvent as ReactPointerEvent } from "react";

/** Less than this is a click with an unsteady hand. */
const SLOP = 3;

/**
 * Follows the pointer from where it went down. Distances are always from the
 * start, so nothing drifts. If the browser takes the pointer away, `onEnd` gets false.
 */
export function startDrag(
  event: ReactPointerEvent<HTMLElement>,
  onMove: (dx: number, dy: number) => void,
  onEnd: (moved: boolean) => void,
) {
  if (event.button !== 0) return;
  const target = event.currentTarget;
  const { pointerId, clientX, clientY } = event;
  target.setPointerCapture(pointerId);
  let moved = false;
  const move = (now: PointerEvent) => {
    if (now.pointerId !== pointerId) return;
    const [dx, dy] = [now.clientX - clientX, now.clientY - clientY];
    if (!moved && Math.hypot(dx, dy) < SLOP) return;
    moved = true;
    onMove(dx, dy);
  };
  const end = (now: PointerEvent) => {
    if (now.pointerId !== pointerId) return;
    target.removeEventListener("pointermove", move);
    target.removeEventListener("pointerup", end);
    target.removeEventListener("pointercancel", end);
    onEnd(moved && now.type === "pointerup");
  };
  target.addEventListener("pointermove", move);
  target.addEventListener("pointerup", end);
  target.addEventListener("pointercancel", end);
}
