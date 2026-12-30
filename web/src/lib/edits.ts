import type { LocalRecording } from "./recorder/store";

/** Places and sizes are shares of the picture, from 0 to 1. Times are seconds in the original. */
export type Mask = {
  id: string;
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
  camera: Camera;
};

export const SHORTEST = 0.5;
export const SMALLEST = 0.02;
export const CAMERA_SIZES = { small: 0.12, medium: 0.16, large: 0.24 };

export function editsOf({ edits, durationMs, hasCamera }: LocalRecording): Edits {
  return {
    start: 0,
    end: durationMs / 1000,
    masks: [],
    bookmarks: [],
    camera: { shown: hasCamera, x: 0, y: 1, size: CAMERA_SIZES.medium },
    ...edits,
  };
}

export const isTrimmed = (edits: Edits, duration: number) =>
  edits.start > 0 || edits.end < duration - 0.001;

/** Changes whenever the finished video would look or sound different. */
export function fingerprint({ start, end, masks, camera }: Edits) {
  return JSON.stringify([start, end, masks.map((mask) => ({ ...mask, id: undefined })), camera]);
}

/** The bookmarks that are still in the video, at their times in the finished copy. */
export function keptBookmarks({ start, end, bookmarks }: Edits) {
  return bookmarks
    .filter(({ at }) => at >= start && at <= end)
    .sort((a, b) => a.at - b.at)
    .map(({ at, label, note }) => ({ at_ms: Math.round((at - start) * 1000), label, note }));
}
