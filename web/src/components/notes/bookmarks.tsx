import { BookmarkMark, bookmarkLabels } from "@/components/bookmark-mark";
import type { Bookmark } from "@/lib/api";
import { clock } from "@/lib/format";

type BookmarksProps = { bookmarks: Bookmark[]; onSeek: (ms: number) => void };

export function Bookmarks({ bookmarks, onSeek }: BookmarksProps) {
  return (
    <ul className="divide-y divide-line">
      {bookmarks.map((bookmark, index) => (
        <li key={index}>
          <button
            type="button"
            onClick={() => onSeek(bookmark.at_ms)}
            className="flex min-h-11 w-full items-baseline gap-3 rounded-small py-2.5 text-left hover:bg-raised"
          >
            <span className="font-mono text-small text-text-2 tabular-nums">{clock(bookmark.at_ms)}</span>
            <span className="flex w-24 shrink-0 items-center gap-2 self-start">
              <BookmarkMark label={bookmark.label} size={10} />
              {bookmarkLabels[bookmark.label]}
            </span>
            <span className="min-w-0 flex-1 whitespace-pre-line text-text-2 wrap-anywhere">{bookmark.note}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
