import { ArrowsLeftRightIcon, BugIcon, CheckCircleIcon } from "@phosphor-icons/react/ssr";
import type { BookmarkLabel } from "@/lib/edits";

export const bookmarkLabels: Record<BookmarkLabel, string> = {
  bug: "Bug",
  change: "Change",
  decision: "Decision",
};

const icons = { bug: BugIcon, change: ArrowsLeftRightIcon, decision: CheckCircleIcon };

/** Told apart by shape, so no colour is needed. */
export function BookmarkMark({ label, size = 16 }: { label: BookmarkLabel; size?: number }) {
  const Icon = icons[label];
  return <Icon aria-hidden size={size} className="shrink-0" />;
}
