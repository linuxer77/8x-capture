export type Kind = "email" | "key" | "password" | "card" | "phone" | "account" | "other";
export type Span = { from: number; to: number; kind: Kind };

/** Formats that are private wherever they appear. The model is for everything that has no format. */
const RULES: [Kind, RegExp][] = [
  ["email", /[\w.%+-]+ ?@ ?[\w-]+(?: ?\. ?[a-z]{2,})+/gi],
  ["key", /\b[a-z][a-z0-9+.-]*: ?\/\/ ?[^\s:@/]*:[^\s@]+@\S+/gi],
  ["key", /\b(?:sk|pk|rk|whsec|ghp|gho|ghs|ghu|github_pat|xox[abps]|glpat|npm|hf|AKIA|ASIA|AIza|eyJ)[\w-]{10,}(?:\.[\w-]+)*/g],
  ["key", /\b[a-z]{2,10}_(?:test|live|prod|dev|secret|key)_[\w-]{6,}/gi],
  ["key", /BEGIN [A-Z ]*PRIVATE KEY/g],
  ["account", /\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){3,7}(?: ?[A-Z0-9]{1,3})?\b/g],
  ["phone", /\+\d[\d ().-]{7,}\d/g],
];
/** Only what comes after the label is private. */
const LABELLED = /\b(pass(?:word|wd|phrase)?|pwd|secret|token|(?:api|access|secret|private)[ _-]?key|client[ _-]?secret)\b["']?\s*[:=]\s*["']?([^\s"'•*]\S{3,})/gi;
const CARD = /\b\d(?:[ -]?\d){12,18}\b/g;
const LONG = /[A-Za-z0-9_-]{20,}/g;

export function spansIn(text: string): Span[] {
  const found: Span[] = [];
  const add = (kind: Kind, from: number, length: number) => found.push({ kind, from, to: from + length });
  for (const [kind, rule] of RULES) for (const match of text.matchAll(rule)) add(kind, match.index, match[0].length);
  for (const match of text.matchAll(LABELLED)) {
    const value = match[2];
    add(/pass|pwd/i.test(match[1]) ? "password" : "key", match.index + match[0].length - value.length, value.length);
  }
  for (const match of text.matchAll(CARD)) if (isCard(match[0])) add("card", match.index, match[0].length);
  for (const match of text.matchAll(LONG)) if (isRandom(match[0])) add("key", match.index, match[0].length);
  return join(found);
}

const NAME = /^\W*(?:(?:your|current|new|admin|root|user|database|live|test|secret|private|access|personal) )*(?:(pass(?:word|phrase|code)?|pin)|(?:api|access|secret|private|license|recovery)[ _-]?(?:key|token|code)|secret|token|client secret)\s*:?\s*$/i;

/** What a label such as "API key" says about the value beside or below it. */
export function labelFor(text: string): Kind | undefined {
  const match = NAME.exec(text);
  return match ? (match[1] ? "password" : "key") : undefined;
}

/** Joins the ones that overlap. The first kind found wins, except that anything beats "other". */
export function join(spans: Span[]) {
  const joined: Span[] = [];
  for (const span of [...spans].sort((a, b) => a.from - b.from)) {
    const last = joined.at(-1);
    if (last && span.from <= last.to) {
      last.to = Math.max(last.to, span.to);
      if (last.kind === "other") last.kind = span.kind;
    } else joined.push({ ...span });
  }
  return joined;
}

/** The check digit every payment card has. */
function isCard(text: string) {
  const digits = text.replace(/\D/g, "");
  const sum = [...digits].reverse().reduce((total, digit, at) => {
    const value = Number(digit) * (at % 2 ? 2 : 1);
    return total + (value > 9 ? value - 9 : value);
  }, 0);
  return digits.length >= 13 && sum % 10 === 0;
}

/** Keys mix letters and digits all the way through. File names, ids with words, and commits don't. */
function isRandom(text: string) {
  if (/^[0-9a-f]+$/i.test(text) || /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(text)) return false;
  const switches = text.match(/[a-z](?=[0-9A-Z])|[0-9](?=[A-Za-z])|[A-Z](?=[0-9])/g)?.length ?? 0;
  return switches >= text.length / 5;
}
