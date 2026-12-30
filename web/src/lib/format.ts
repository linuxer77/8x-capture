export function clock(ms: number) {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}

export function fileSize(bytes: number) {
  const mb = bytes / 1e6;
  if (mb < 0.1) return "under 0.1 MB";
  return mb < 1000 ? `${mb.toFixed(mb < 10 ? 1 : 0)} MB` : `${(mb / 1000).toFixed(1)} GB`;
}

const time = new Intl.DateTimeFormat(undefined, { timeStyle: "short" });
const day = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });

const full = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

/** A name that's still true tomorrow, unlike "today at 14:20". */
export function defaultTitle(at: number) {
  return `Recording, ${full.format(at)}`;
}

/** "today at 14:20", or "28 Dec 2026 at 14:20". */
export function when(at: number) {
  const date = new Date(at);
  const now = new Date();
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const name =
    date.toDateString() === now.toDateString()
      ? "today"
      : date.toDateString() === yesterday.toDateString()
        ? "yesterday"
        : day.format(date);
  return `${name} at ${time.format(date)}`;
}
