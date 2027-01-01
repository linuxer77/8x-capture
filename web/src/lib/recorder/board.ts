import type { Drawing, DrawingTool, Freeze } from "@/lib/edits";

/**
 * What's drawn while recording. Nothing here touches the recording: it's a list of
 * edits for the shared copy. Places are shares of the picture.
 */
export function makeBoard(seconds: () => number, changed: () => void) {
  let drawings: Drawing[] = [];
  let freezes: Freeze[] = [];
  /** What was drawn on the picture that's frozen now, oldest first. */
  let made: string[] = [];
  let drawing: Drawing | undefined;

  return {
    edits: () => ({ drawings: [...drawings], freezes: [...freezes] }),
    /** The drawings on the frozen picture. */
    drawn: () => drawings.filter(({ id }) => made.includes(id)),

    /** The shared copy holds this moment's picture until `unfreeze`. The sound goes on. */
    freeze() {
      made = [];
      // Without an end it lasts until the recording does, in case it stops first.
      freezes = [...freezes, { start: seconds(), end: Infinity }];
      changed();
    },
    unfreeze() {
      const end = seconds();
      const ids = made;
      freezes = freezes
        .map((freeze) => (freeze.end === Infinity ? { ...freeze, end } : freeze))
        .filter(({ start }) => end > start);
      drawings = drawings.map((other) => (ids.includes(other.id) ? { ...other, end } : other));
      made = [];
      changed();
    },

    begin(tool: DrawingTool, color: string, x: number, y: number) {
      drawing = { id: crypto.randomUUID(), tool, color, points: [[x, y, seconds()]] };
      drawings = [...drawings, drawing];
      made.push(drawing.id);
    },
    move(x: number, y: number) {
      if (!drawing) return;
      const [lastX, lastY] = drawing.points[drawing.points.length - 1];
      // Smaller steps than this can't be seen.
      if (Math.hypot(x - lastX, y - lastY) > 0.001) drawing.points.push([x, y, seconds()]);
    },
    lift() {
      // A click with anything but the pen makes nothing.
      const nothing = drawing && drawing.tool !== "pen" && drawing.points.length < 2;
      drawing = undefined;
      if (nothing) this.undo();
      else changed();
    },
    undo() {
      const last = made.pop();
      drawings = drawings.filter(({ id }) => id !== last);
      changed();
    },
  };
}

export type Board = ReturnType<typeof makeBoard>;
