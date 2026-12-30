import type { Line, ScreenLine } from "@/lib/api";

/** The same limits as `shown` in the API's `screen.rs`. */
const MOST_TOLD = 24_000;
const MOST_FOUND = 50;

export type Shown = { at: number; texts: string[] };

/** What appeared and when, each text once. */
export function appeared(lines: ScreenLine[]) {
  const before = new Set<string>();
  const moments: Shown[] = [];
  for (const { start_ms, text } of lines) {
    const known = text.toLowerCase();
    if ((text.match(/[\p{L}\p{N}]/gu)?.length ?? 0) < 2 || before.has(known)) continue;
    before.add(known);
    const last = moments.at(-1);
    if (last?.at === start_ms) last.texts.push(text);
    else moments.push({ at: start_ms, texts: [text] });
  }
  return moments;
}

/** What an AI is sent about the screen. */
export function told(lines: ScreenLine[]) {
  const moments = appeared(lines).map(({ at, texts }) => ({ at, letters: [...texts.join("\n")] }));
  const each = share(moments.map(({ letters }) => letters.length));
  return moments.map(({ at, letters }) => ({ at, text: letters.slice(0, each).join("") }));
}

/** How many letters each moment may use. Short ones leave what they don't need to long ones. */
function share(sizes: number[]) {
  let left = MOST_TOLD;
  for (const [index, size] of sizes.sort((a, b) => a - b).entries()) {
    const each = Math.floor(left / (sizes.length - index));
    if (size > each) return each;
    left -= size;
  }
  return MOST_TOLD;
}

export type Match = { at: number; text: string; shown: boolean };

/** Where a word was said or shown, in order. */
export function find(query: string, said: Line[], shown: ScreenLine[]): Match[] {
  const wanted = query.trim().toLowerCase();
  if (!wanted) return [];
  const until = new Map<string, number>();
  const seen = shown.filter(({ text, start_ms, end_ms }) => {
    if (!text.toLowerCase().includes(wanted)) return false;
    // Text that only moved, like when scrolling, is one match.
    const again = start_ms - (until.get(text) ?? -Infinity) < 3000;
    until.set(text, end_ms);
    return !again;
  });
  return [
    ...said.filter(({ text }) => text.toLowerCase().includes(wanted)).map(({ start_ms, text }) => ({ at: start_ms, text, shown: false })),
    ...seen.map(({ start_ms, text }) => ({ at: start_ms, text, shown: true })),
  ]
    .sort((a, b) => a.at - b.at)
    .slice(0, MOST_FOUND);
}
