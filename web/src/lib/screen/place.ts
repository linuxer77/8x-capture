import type { ScreenLine } from "@/lib/api";
import type { Line } from "../find/flinch";
import { trusted } from "./trust";

const LONGEST_LINE = 500;
const round = (share: number) => Math.round(Math.min(1, Math.max(0, share)) * 10_000) / 10_000;

/** Where a line is in the picture, in shares of it, or nothing if it was only guessed. */
export function place(line: Line, ms: number, width: number, height: number): ScreenLine[] {
  const [, y, , h] = line.box;
  const kept = trusted(line);
  if (!kept) return [];
  const { text, at } = withoutSpecks(kept);
  if (!/[\p{L}\p{N}]/u.test(text)) return [];
  // `at` is the middle of each letter.
  const half = 0.2 * h;
  const words = [...text.slice(0, LONGEST_LINE).matchAll(/\S+/g)];
  const last = words.at(-1)!;
  const starts = words.map((word) => round((at[word.index] - half) / width));
  const until = (at[last.index + last[0].length - 1] + half) / width;
  return [
    {
      start_ms: ms,
      end_ms: ms,
      x: starts[0],
      y: round(y / height),
      w: round(until - starts[0]),
      h: round(h / height),
      text: words.map(([word]) => word).join(" "),
      words: starts,
    },
  ];
}

/** A speck beside a line is sometimes read as a dot. It's further away than letters are from each other. */
function withoutSpecks({ text, at }: Pick<Line, "text" | "at">) {
  const gaps = at.slice(1).map((x, index) => x - at[index]);
  const usual = [...gaps].sort((a, b) => a - b)[gaps.length >> 1];
  const isSpeck = (mark: string, gap: number) => /[^\p{L}\p{N}\s]/u.test(mark) && gap > 1.6 * usual;
  const from = gaps.length && isSpeck(text[0], gaps[0]) ? 1 : 0;
  const to = text.length - (gaps.length > 1 && isSpeck(text.at(-1)!, gaps.at(-1)!) ? 1 : 0);
  return { text: text.slice(from, to), at: at.slice(from, to) };
}
