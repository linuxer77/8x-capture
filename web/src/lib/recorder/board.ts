import { type Drawing, type DrawingTool, type Freeze, type Mask, SMALLEST } from "@/lib/edits";

type Place = Pick<Mask, "x" | "y" | "width" | "height">;
/** Taken away this soon, something hidden was a mistake. */
const MISTAKE_S = 5;

/**
 * What's drawn and hidden while recording. Nothing here touches the recording: it's a list of
 * edits for the shared copy. Places are shares of the picture.
 */
export function makeBoard(seconds: () => number, changed: () => void) {
  let drawings: Drawing[] = [];
  let freezes: Freeze[] = [];
  let masks: Mask[] = [];
  /** When each was made. They all start at the beginning. */
  const hiddenAt = new Map<string, number>();
  /** Counts the freezes, so that one can't end the next. */
  let freeze = 0;
  /** What was drawn on the picture that's frozen now, oldest first. */
  let made: string[] = [];
  let drawing: Drawing | undefined;

  return {
    edits: () => ({ drawings: [...drawings], freezes: [...freezes], masks: [...masks] }),

    /** What's hidden now. */
    hidden: () => masks.filter(({ end }) => end === Infinity),
    /**
     * Hides a place in the whole recording, as the editor does. It was on screen before
     * anyone could hide it, and the video may be shared as soon as it stops.
     */
    hide({ x, y, width, height }: Place) {
      const size = { width: Math.max(width, SMALLEST), height: Math.max(height, SMALLEST) };
      const id = crypto.randomUUID();
      hiddenAt.set(id, seconds());
      masks = [
        ...masks,
        { id, kind: "blur", x: Math.min(x, 1 - size.width), y: Math.min(y, 1 - size.height), ...size, start: 0, end: Infinity },
      ];
      changed();
    },
    /** From now on it's shown. What was hidden until now stays hidden. */
    stopHiding(id: string) {
      const end = seconds();
      const mistake = end - (hiddenAt.get(id) ?? 0) < MISTAKE_S;
      masks = mistake ? masks.filter((mask) => mask.id !== id) : masks.map((mask) => (mask.id === id ? { ...mask, end } : mask));
      changed();
    },

    /** The drawings on the frozen picture. */
    drawn: () => drawings.filter(({ id }) => made.includes(id)),

    /**
     * The shared copy holds the picture from `start` until `unfreeze`. The sound goes on.
     * Gives the number to end it with, or nothing if the picture is already frozen.
     */
    freeze(start = seconds()) {
      if (freezes.some(({ end }) => end === Infinity)) return;
      made = [];
      // Without an end it lasts until the recording does, in case it stops first.
      freezes = [...freezes, { start: Math.max(start, freezes.at(-1)?.end ?? 0), end: Infinity }];
      changed();
      return ++freeze;
    },
    unfreeze(which = freeze) {
      if (which !== freeze) return;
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
