import type { LocalRecording } from "./recorder/store";

/** Places and sizes are shares of the picture, from 0 to 1. Times are seconds in the original. */
export type Mask = {
  id: string;
  /** Boxes that hide the same thing at different moments. */
  group?: string;
  kind: "blur" | "box" | "highlight";
  x: number;
  y: number;
  width: number;
  height: number;
  start: number;
  end: number;
};

export type BookmarkLabel = "bug" | "change" | "decision";
export type Bookmark = { id: string; at: number; label: BookmarkLabel; note: string };

export type DrawingTool = "pen" | "arrow" | "box";
/** Each point has its place and the second it appears. */
export type Drawing = {
  id: string;
  tool: DrawingTool;
  color: string;
  points: [x: number, y: number, at: number][];
  /** When it goes away. Without it, it stays until the end. */
  end?: number;
};

/** The picture stands still while the sound goes on, for drawing on it. */
export type Freeze = { start: number; end: number };

export type Camera = {
  shown: boolean;
  /** Across and down the space it can move in, so that no size hangs over the edge. */
  x: number;
  y: number;
  /** Share of the picture's width. */
  size: number;
};

export type Edits = {
  start: number;
  end: number;
  masks: Mask[];
  bookmarks: Bookmark[];
  drawings: Drawing[];
  freezes: Freeze[];
  camera: Camera;
};

export const SHORTEST = 0.5;
export const SMALLEST = 0.02;
export const CAMERA_SIZES = { small: 0.12, medium: 0.16, large: 0.24 };

export function editsOf({ edits, durationMs, hasCamera }: LocalRecording): Edits {
  const duration = durationMs / 1000;
  // Made while recording, and still on when it stopped.
  const ended = <T extends { end: number }>(items: T[] = []) =>
    items.map((item) => (item.end === Infinity ? { ...item, end: duration } : item));
  return {
    start: 0,
    end: duration,
    bookmarks: [],
    drawings: [],
    camera: { shown: hasCamera, x: 0, y: 1, size: CAMERA_SIZES.medium },
    ...edits,
    masks: ended(edits?.masks),
    freezes: ended(edits?.freezes),
  };
}

/** The moment whose picture is shown at `time`: an earlier one while it's frozen. */
export const pictureTime = ({ freezes }: Edits, time: number) =>
  freezes.find(({ start, end }) => time >= start && time < end)?.start ?? time;

export const spanOf = ({ points, end }: Drawing, duration: number) => ({ start: points[0][2], end: end ?? duration });

/** The same drawing at another time. */
export function moveDrawing(drawing: Drawing, { start, end }: { start: number; end: number }): Drawing {
  const by = start - drawing.points[0][2];
  return { ...drawing, end, points: drawing.points.map(([x, y, at]) => [x, y, at + by]) };
}

export const isTrimmed = (edits: Edits, duration: number) =>
  edits.start > 0 || edits.end < duration - 0.001;

/** Changes whenever the finished video would look or sound different. */
export function fingerprint({ start, end, masks, camera, drawings, freezes }: Edits) {
  const parts: unknown[] = [start, end, masks.map((mask) => ({ ...mask, id: undefined, group: undefined })), camera];
  if (drawings.length || freezes.length) parts.push(drawings, freezes);
  return JSON.stringify(parts);
}

/** The bookmarks that are still in the video, at their times in the finished copy. */
export function keptBookmarks({ start, end, bookmarks }: Edits) {
  return bookmarks
    .filter(({ at }) => at >= start && at <= end)
    .sort((a, b) => a.at - b.at)
    .map(({ at, label, note }) => ({ at_ms: Math.round((at - start) * 1000), label, note }));
}
