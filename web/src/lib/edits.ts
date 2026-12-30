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
/** Made while recording. Each point has its place and the second it was drawn, so it appears the way it was drawn. */
export type Drawing = {
  id: string;
  tool: DrawingTool;
  color: string;
  points: [x: number, y: number, at: number][];
  /** When it was cleared. Without it, it stays until the end. */
  end?: number;
};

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
  camera: Camera;
};

export const SHORTEST = 0.5;
export const SMALLEST = 0.02;
export const CAMERA_SIZES = { small: 0.12, medium: 0.16, large: 0.24 };

export function editsOf({ edits, durationMs, hasCamera }: LocalRecording): Edits {
  const duration = durationMs / 1000;
  return {
    start: 0,
    end: duration,
    bookmarks: [],
    drawings: [],
    camera: { shown: hasCamera, x: 0, y: 1, size: CAMERA_SIZES.medium },
    ...edits,
    // Made while recording, and still on when it stopped.
    masks: (edits?.masks ?? []).map((mask) => (mask.end === Infinity ? { ...mask, end: duration } : mask)),
  };
}

export const isTrimmed = (edits: Edits, duration: number) =>
  edits.start > 0 || edits.end < duration - 0.001;

/** Changes whenever the finished video would look or sound different. */
export function fingerprint({ start, end, masks, camera, drawings }: Edits) {
  const parts = [start, end, masks.map((mask) => ({ ...mask, id: undefined, group: undefined })), camera];
  return JSON.stringify(drawings.length ? [...parts, drawings] : parts);
}

/** The bookmarks that are still in the video, at their times in the finished copy. */
export function keptBookmarks({ start, end, bookmarks }: Edits) {
  return bookmarks
    .filter(({ at }) => at >= start && at <= end)
    .sort((a, b) => a.at - b.at)
    .map(({ at, label, note }) => ({ at_ms: Math.round((at - start) * 1000), label, note }));
}
