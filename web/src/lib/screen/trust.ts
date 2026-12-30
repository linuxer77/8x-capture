import type { Line } from "../find/flinch";

/**
 * How sure the reader must be. Measured on made-up desktops: real text is nearly always above
 * 0.95, also when it's small. Icons and letters too small to read are mostly below 0.9.
 */
const SURE = 0.94;
const SURE_WORD = 0.8;

const isClock = (text: string) => /^\W*\d{1,2}(:\d{2}){1,2}\W*$/.test(text);
/** Letters of two alphabets in one word were guessed. */
const isMixed = (word: string) => /[A-Za-z]/.test(word) && /\p{Script=Cyrillic}/u.test(word);
/** Such as `ms` or `OK`. */
const isPlain = (text: string) => /^[A-Za-z0-9]{2,}$/.test(text);
const count = (text: string) => text.match(/[\p{L}\p{N}]/gu)?.length ?? 0;
const mean = (all: number[]) => all.reduce((sum, one) => sum + one, 0) / Math.max(1, all.length);

/**
 * What's left of a line without the parts that were guessed. The reader always answers with
 * letters, also for icons, pictures and tiny text. Running clocks are left out too.
 */
export function trusted({ text, at, sure }: Pick<Line, "text" | "at" | "sure">) {
  const words = [...text.matchAll(/\S+/g)].map(({ 0: word, index: from }) => {
    const to = from + word.length;
    const letters = count(word);
    const share = mean(sure.slice(from, to));
    return { from, to, fine: letters > 0 && !isMixed(word) && share >= (letters < 3 && !isPlain(word) ? SURE : SURE_WORD) };
  });
  // Icons are beside text. A doubtful word inside a sentence stays, so that it still reads well.
  const [first, last] = [words.find(({ fine }) => fine), words.findLast(({ fine }) => fine)];
  if (!first || !last) return;
  const kept = { text: text.slice(first.from, last.to), at: at.slice(first.from, last.to) };
  const letters = count(kept.text);
  // One or two of them alone are more often an icon than a word.
  if (letters < 2 || (letters < 3 && !isPlain(kept.text)) || isClock(kept.text)) return;
  if (mean(sure.slice(first.from, last.to)) < SURE) return;
  if (words.filter(({ fine }) => fine).length < words.length * 0.6) return;
  return kept;
}
