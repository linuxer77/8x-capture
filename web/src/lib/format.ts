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

/** "today at 14:20", or "on 28 Dec 2026 at 14:20", for something still to come. */
export function until(at: number) {
  const date = new Date(at);
  const now = new Date();
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const name =
    date.toDateString() === now.toDateString()
      ? "today"
      : date.toDateString() === tomorrow.toDateString()
        ? "tomorrow"
        : `on ${day.format(date)}`;
  return `${name} at ${time.format(date)}`;
}

/** "00:03.2", for places where a tenth of a second matters. */
export function exactTime(seconds: number) {
  const tenths = Math.round(seconds * 10);
  return `${clock(Math.floor(tenths / 10) * 1000)}.${tenths % 10}`;
}

/** Reads "1:23.4" or "83.4" as seconds. */
export function parseTime(text: string) {
  const parts = /^(?:(\d{1,3}):)?(\d{1,4}(?:[.,]\d+)?)$/.exec(text.trim());
  if (!parts) return undefined;
  return Number(parts[1] ?? 0) * 60 + Number(parts[2].replace(",", "."));
}

/** Such as "1 video" or "3 videos". */
export const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
