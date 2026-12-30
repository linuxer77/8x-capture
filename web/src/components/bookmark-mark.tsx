import type { BookmarkLabel } from "@/lib/edits";

export const bookmarkLabels: Record<BookmarkLabel, string> = {
  bug: "Bug",
  change: "Change",
  decision: "Decision",
};

/** Told apart by shape, so no colour is needed. */
export function BookmarkMark({ label, size = 12 }: { label: BookmarkLabel; size?: number }) {
  return (
    <svg aria-hidden width={size} height={size} viewBox="0 0 12 12" fill="currentColor" className="shrink-0">
      {label === "bug" && <circle cx="6" cy="6" r="5" />}
      {label === "change" && <path d="M6 0 12 6 6 12 0 6Z" />}
      {label === "decision" && <rect x="1.5" y="1.5" width="9" height="9" />}
    </svg>
  );
}
