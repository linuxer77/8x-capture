import * as ort from "onnxruntime-web/wasm";
import { join, labelFor, type Span, spansIn } from "./rules";

/**
 * Flinch 0.12 by Abhishek Khanra (Apache 2.0, github.com/IshekKhal/flinch), run in the browser.
 * One small network finds lines of text, one reads them, and one decides from the words and
 * the layout which are private. Its numbers below come from its own `flinch.py`.
 */
const [WIDE, HIGH] = [960, 544];
const [ACROSS, DOWN] = [480, 272];
const TEXT = logit(0.85);
const QR = logit(0.45);
const PRIVATE = logit(0.5);
const PRIVATE_LETTER = logit(0.45);
const [LINE_WIDE, LINE_HIGH] = [320, 32];
const [BATCH, STEPS, CLASSES] = [32, 80, 265];
const MOST_LINES = 96;
const MOST_PIECES = 128;
const LONGEST = 128;
const LETTERS = letters();
/** Cyrillic letters that look the same. One of these in a Latin word was misread. */
const LATIN = new Map([..."АВЕКМНОРСТУХІаеорсухі"].map((letter, at) => [letter, "ABEKMHOPCTYXIaeopcyxi"[at]]));

/** x, y, width and height in pixels. */
export type Box = [x: number, y: number, width: number, height: number];
/** One line of text on the screen. `at` is where each letter is, in pixels, and `sure` how sure the reader is of it. */
export type Line = { box: Box; text: string; at: number[]; sure: number[]; spans: Span[] };
/** Enough for a screen full of code. Finding private details looks at every moment, so it has lower limits. */
export const FULL_SCREEN = { lines: 400, pieces: 900 };
export type Reading = { lines: Line[]; codes: Box[] };

type Letter = { letter: string; at: number; sure: number };
type Piece = { box: Box; pixels: Float32Array; letters: Letter[] };

function logit(share: number) {
  return Math.log(share / (1 - share));
}

function letters() {
  const range = (from: number, to: number) =>
    Array.from({ length: to - from + 1 }, (_, at) => String.fromCodePoint(from + at));
  const latin =
    "ÄÖÜäöüßÀÂÆÇÈÉÊËÎÏÔŒÙÛÜŸàâæçèéêëîïôœùûüÿÁÉÍÑÓÚÜáéíñóúü¿¡ÀÁÂÃÇÉÊÍÓÔÕÚàáâãçéêíóôõúĄĆĘŁŃÓŚŹŻąćęłńóśźżÇĞİÖŞÜçğıöşü";
  const russian = "АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ";
  return [
    ...range(32, 126),
    ...[...new Set(latin)].sort((a, b) => a.codePointAt(0)! - b.codePointAt(0)!),
    ...russian,
    ...russian.toLowerCase(),
    ..."ӘҒҚҢӨҰҮҺІәғқңөұүһі•€£₽₸—–«»№",
  ];
}

/** Without `judging` it only reads, and doesn't load the network that says what's private. */
export async function loadFlinch(judging = true) {
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.wasmPaths = {
    wasm: new URL("onnxruntime-web/ort-wasm-simd-threaded.wasm", import.meta.url).href,
  };
  const [finder, reader, judge] = await Promise.all(
    ["det_v9", "ocr_v8_b32", ...(judging ? ["layout_v12b"] : [])].map((name) => ort.InferenceSession.create(`/flinch/${name}.onnx`)),
  );
  const pen = (width: number, height: number) => {
    const paper = new OffscreenCanvas(width, height).getContext("2d", { willReadFrequently: true, alpha: false })!;
    paper.imageSmoothingQuality = "high";
    return paper;
  };
  const whole = pen(WIDE, HIGH);
  const strip = pen(LINE_WIDE, LINE_HIGH);
  let before: Piece[] = [];

  return async function read(frame: OffscreenCanvas, most = { lines: MOST_LINES, pieces: MOST_PIECES }): Promise<Reading> {
    const { width, height } = frame;
    const scale = Math.min(WIDE / width, HIGH / height);
    const [padX, padY] = [Math.floor((WIDE - Math.round(width * scale)) / 2), Math.floor((HIGH - Math.round(height * scale)) / 2)];
    whole.fillStyle = "rgb(114 114 114)";
    whole.fillRect(0, 0, WIDE, HIGH);
    whole.drawImage(frame, padX, padY, Math.round(width * scale), Math.round(height * scale));
    const { data } = whole.getImageData(0, 0, WIDE, HIGH);
    const size = WIDE * HIGH;
    const image = new Float32Array(3 * size);
    // Blue comes first.
    for (let i = 0; i < size; i++) for (let c = 0; c < 3; c++) image[c * size + i] = data[4 * i + 2 - c] / 255;
    const { logits } = await finder.run({ image: new ort.Tensor("float32", image, [1, 3, HIGH, WIDE]) });
    const heat = logits.data as Float32Array;
    const cell = WIDE / ACROSS / scale;
    const place = ([x, y, w, h]: Box): Box => [x * cell - padX / scale, y * cell - padY / scale, w * cell, h * cell];

    const lines = joinLines(
      islands(heat.subarray(0, ACROSS * DOWN), TEXT, true)
        .filter(({ area }) => area >= 2)
        .map(({ box }) => {
          const [x, y, w, h] = place(box);
          return within(x, y, w, h, Math.max(3, 0.04 * w), Math.max(2, 0.42 * h), width, height);
        })
        .filter(([, , w, h]) => w >= 6 && h >= 5),
    ).slice(0, most.lines);
    const codes = islands(heat.subarray(ACROSS * DOWN), QR, false)
      .filter(({ area, most }) => area >= 6 || (area >= 3 && most >= 2))
      .map(({ box }) => within(...place(box), 10, 7, width, height))
      .filter(([, , w, h]) => w >= 24 && h >= 24 && w / h > 0.7 && w / h < 1.4);

    // Long lines are read in overlapping pieces. The largest lines go first when there are too many.
    const rows = lines.map((box) => ({ box, pieces: cut(box) }));
    let room = most.pieces;
    const kept = new Set(
      [...rows]
        .sort((a, b) => weight(b.box) - weight(a.box))
        .filter(({ pieces }) => (pieces.length <= room ? ((room -= pieces.length), true) : false)),
    );
    const used = rows.filter((row) => kept.has(row));
    const pieces = used.flatMap((row) => row.pieces.map((box) => prepare(box)));
    const unread: Piece[] = [];
    for (const piece of pieces) {
      const same = before.find((other) => isSame(other, piece));
      if (same) piece.letters = same.letters;
      else unread.push(piece);
    }
    for (let from = 0; from < unread.length; from += BATCH) await readPieces(unread.slice(from, from + BATCH));
    before = pieces;

    let next = 0;
    const read = used.map(({ box, pieces: { length } }): Line => {
      const found = stitch(pieces.slice(next, (next += length)), box[3]);
      return { box, text: found.map(({ letter }) => letter).join(""), at: found.map(({ at }) => at), sure: found.map(({ sure }) => sure), spans: [] };
    });
    if (judging) await decide(read, width, height);
    else for (const line of read) line.text = inLatin(line.text);
    return { lines: read.filter(({ text }) => text.trim()), codes };

    /** A piece of a line, 32 pixels high and grey, as the reader expects it. */
    function prepare(box: Box): Piece {
      const [x, y, w, h] = box;
      const left = Math.max(0, x - 2);
      const wide = Math.min(width, x + w + 2) - left;
      const drawn = Math.max(1, Math.min(LINE_WIDE, Math.round((wide * LINE_HIGH) / h)));
      strip.drawImage(frame, left, y, wide, h, 0, 0, drawn, LINE_HIGH);
      const { data } = strip.getImageData(0, 0, LINE_WIDE, LINE_HIGH);
      const pixels = new Float32Array(LINE_WIDE * LINE_HIGH);
      const grey = (at: number) => 0.299 * data[4 * at] + 0.587 * data[4 * at + 1] + 0.114 * data[4 * at + 2];
      const edge = Array.from({ length: LINE_HIGH }, (_, row) => grey(row * LINE_WIDE + drawn - 1)).sort((a, b) => a - b);
      const empty = edge[LINE_HIGH / 2] / 127.5 - 1;
      for (let at = 0; at < pixels.length; at++) pixels[at] = at % LINE_WIDE < drawn ? grey(at) / 127.5 - 1 : empty;
      return { box: [left, y, wide / drawn, h], pixels, letters: [] };
    }
  };

  async function readPieces(pieces: Piece[]) {
    const crops = new Float32Array(BATCH * LINE_WIDE * LINE_HIGH);
    pieces.forEach(({ pixels }, at) => crops.set(pixels, at * pixels.length));
    const { logits } = await reader.run({ crops: new ort.Tensor("float32", crops, [BATCH, 1, LINE_HIGH, LINE_WIDE]) });
    const scores = logits.data as Float32Array;
    pieces.forEach((piece, at) => {
      let last = 0;
      for (let step = 0; step < STEPS; step++) {
        const from = (at * STEPS + step) * CLASSES;
        let best = 0;
        for (let i = 1; i < CLASSES; i++) if (scores[from + i] > scores[from + best]) best = i;
        // 0 is "no letter", and the same one twice in a row is one letter.
        if (best && best !== last) {
          const x = piece.box[0] + ((step + 0.5) * (LINE_WIDE / STEPS)) * piece.box[2];
          piece.letters.push({ letter: LETTERS[best - 1], at: x, sure: chance(scores, from, best) });
        }
        last = best;
      }
    });
  }

  /** Marks what's private in each line: known formats, and what the model says. */
  async function decide(lines: Line[], width: number, height: number) {
    if (!lines.length) return;
    const ids = new BigInt64Array(lines.length * LONGEST);
    const shape = new Float32Array(lines.length * 6);
    lines.forEach(({ box: [x, y, w, h], text }, row) => {
      [...text].slice(0, LONGEST).forEach((letter, at) => {
        ids[row * LONGEST + at] = BigInt(LETTERS.indexOf(letter) + 1);
      });
      shape.set([x / width, y / height, w / width, h / height, Math.min(w / h, 20) / 20, 0], row * 6);
    });
    const out = await judge.run({
      char_ids: new ort.Tensor("int64", ids, [lines.length, LONGEST]),
      geom: new ort.Tensor("float32", shape, [lines.length, 6]),
    });
    const [whole, single] = [out.box_logits.data as Float32Array, out.char_logits.data as Float32Array];
    lines.forEach((line, row) => {
      line.text = inLatin(line.text);
      const spans = spansIn(line.text);
      if (whole[row] >= PRIVATE) {
        const length = Math.min(line.text.length, LONGEST);
        const marked = Array.from({ length }, (_, at) => at).filter((at) => single[row * LONGEST + at] >= PRIVATE_LETTER);
        const [from, to] = [marked[0] ?? 0, (marked.at(-1) ?? length - 1) + 1];
        const share = (to - from) / Math.max(1, length);
        const part = line.text.length >= 16 && marked.length >= 2 && share >= 0.2 && share <= 0.75;
        spans.push({ kind: "other", ...(part ? { from, to } : { from: afterName(line.text), to: line.text.length }) });
      }
      line.spans = join(spans);
    });
    for (const label of lines) {
      const kind = labelFor(label.text);
      const value = kind && valueOf(label, lines);
      if (value) value.line.spans = join([...value.line.spans, { ...value.span, kind }]);
    }
  }
}

const inLatin = (text: string) =>
  text.replace(/\S*[A-Za-z0-9]\S*/g, (word) => word.replace(/[^ -~]/g, (letter) => LATIN.get(letter) ?? letter));

/** The value a label is for: the closest one to its right in the same row, or else right below it. */
function valueOf({ box: [x, y, w, h] }: Line, lines: Line[]) {
  const middle = y + h / 2;
  const [beside] = lines
    .filter(({ box: [vx, vy, , vh] }) => vx > x + w * 0.8 && middle > vy && middle < vy + vh)
    .sort((a, b) => a.box[0] - b.box[0]);
  const [below] = lines
    .filter(({ box: [vx, vy] }) => Math.abs(vx - x) < 2 * h && vy > middle && vy < y + 3 * h)
    .sort((a, b) => a.box[1] - b.box[1]);
  for (const line of [beside, below]) {
    // One word, and not the dots that stand for a hidden one.
    const word = line && /^\W*([^\s•*.]\S{3,})\W*$/.exec(line.text);
    if (word) return { line, span: { from: 0, to: line.text.length } };
  }
}

/** In `API_URL=value`, only the value is private. */
const afterName = (text: string) => /^\s*[\w.-]{2,40}\s*=\s*(?=\S)/.exec(text)?.[0].length ?? 0;

/** Where a part of a line is on the screen, with room for the letters' own width. */
export function boxOf({ box: [x, y, w, h], at, text }: Line, { from, to }: Omit<Span, "kind">): Box {
  const [first, last] = [at[from], at[to - 1]];
  const left = from === 0 ? x : Math.max(x, first - 0.6 * h);
  const right = to >= text.length ? x + w : Math.min(x + w, last + 0.7 * h);
  return [left - 0.2 * h, y - 0.12 * h, right - left + 0.4 * h, 1.24 * h];
}

function within(x: number, y: number, w: number, h: number, padX: number, padY: number, width: number, height: number): Box {
  const left = Math.max(0, Math.floor(x - padX));
  const top = Math.max(0, Math.floor(y - padY));
  return [left, top, Math.min(width, Math.ceil(x + w + padX)) - left, Math.min(height, Math.ceil(y + h + padY)) - top];
}

/** Groups of touching cells above a level. */
function islands(heat: Float32Array, level: number, widen: boolean) {
  const on = new Uint8Array(heat.length);
  for (let at = 0; at < heat.length; at++) {
    if (heat[at] <= level) continue;
    on[at] = 1;
    if (widen && at % ACROSS) on[at - 1] = 1;
    if (widen && at % ACROSS < ACROSS - 1) on[at + 1] = 1;
  }
  const found: { box: Box; area: number; most: number }[] = [];
  const queue: number[] = [];
  for (let start = 0; start < on.length; start++) {
    if (!on[start]) continue;
    let [left, right, top, bottom, area, most] = [ACROSS, 0, DOWN, 0, 0, -Infinity];
    on[start] = 0;
    queue.push(start);
    while (queue.length) {
      const at = queue.pop()!;
      const [x, y] = [at % ACROSS, Math.floor(at / ACROSS)];
      [left, right, top, bottom] = [Math.min(left, x), Math.max(right, x), Math.min(top, y), Math.max(bottom, y)];
      area++;
      most = Math.max(most, heat[at]);
      for (let ny = Math.max(0, y - 1); ny <= Math.min(DOWN - 1, y + 1); ny++) {
        for (let nx = Math.max(0, x - 1); nx <= Math.min(ACROSS - 1, x + 1); nx++) {
          const near = ny * ACROSS + nx;
          if (on[near]) {
            on[near] = 0;
            queue.push(near);
          }
        }
      }
    }
    found.push({ box: [left, top, right - left + 1, bottom - top + 1], area, most });
  }
  return found;
}

/** Joins pieces of one line that were found apart, such as the parts of an address. */
function joinLines(boxes: Box[]) {
  const lines = [...boxes];
  for (let changed = true; changed; ) {
    changed = false;
    for (let a = 0; a < lines.length; a++) {
      for (let b = a + 1; b < lines.length; b++) {
        const [[ax, ay, aw, ah], [bx, by, bw, bh]] = [lines[a], lines[b]];
        const low = Math.min(ah, bh);
        const shared = Math.min(ay + ah, by + bh) - Math.max(ay, by);
        const gap = Math.max(ax, bx) - Math.min(ax + aw, bx + bw);
        if (low / Math.max(ah, bh) < 0.75 || shared < 0.7 * low || gap < -0.35 * low || gap > 0.45 * low) continue;
        const [x, y] = [Math.min(ax, bx), Math.min(ay, by)];
        lines[a] = [x, y, Math.max(ax + aw, bx + bw) - x, Math.max(ay + ah, by + bh) - y];
        lines.splice(b--, 1);
        changed = true;
      }
    }
  }
  return lines.sort((a, b) => a[1] - b[1] || a[0] - b[0]);
}

const weight = ([, , w, h]: Box) => w * h * (1 + 0.1 * Math.min(w / h, 15)) * (w / h > 6 ? 4 : 1);

/** The reader sees ten times as wide as high, so longer lines overlap by two fifths. */
function cut([x, y, w, h]: Box): Box[] {
  if (w / h <= 10) return [[x, y, w, h]];
  const wide = Math.max(32, Math.floor(9.5 * h));
  const pieces: Box[] = [];
  for (let from = x; ; from += Math.max(16, Math.round(wide * 0.6))) {
    if (from + wide >= x + w) return [...pieces, [Math.max(x, x + w - wide), y, Math.min(w, wide), h]];
    pieces.push([from, y, wide, h]);
  }
}

function isSame({ box: a, pixels: old }: Piece, { box: b, pixels }: Piece) {
  if (Math.abs(a[0] - b[0]) > 2 || Math.abs(a[1] - b[1]) > 2 || Math.abs(a[3] - b[3]) > 2) return false;
  let apart = 0;
  for (let at = 0; at < pixels.length; at++) apart += Math.abs(pixels[at] - old[at]);
  return apart / pixels.length < 0.012;
}

/** How likely the best letter is, from 0 to 1. */
function chance(scores: Float32Array, from: number, best: number) {
  let all = 0;
  for (let i = 0; i < CLASSES; i++) all += Math.exp(scores[from + i] - scores[from + best]);
  return 1 / all;
}

/** Each overlap is cut in the middle, where both pieces saw the letters whole. */
function stitch(pieces: Piece[], high: number) {
  const line: Letter[] = [];
  pieces.forEach(({ box: [left, , step], letters }, index) => {
    const before = pieces[index - 1]?.box;
    const after = pieces[index + 1]?.box;
    const start = before ? (left + before[0] + LINE_WIDE * before[2]) / 2 : -Infinity;
    const end = after ? (after[0] + left + LINE_WIDE * step) / 2 : Infinity;
    for (const next of letters) {
      if (next.at < start - 0.15 * high || next.at >= end + 0.15 * high) continue;
      const last = line.at(-1);
      const again = before && last && last.letter === next.letter && Math.abs(last.at - next.at) < 0.3 * high && next.at < start + 0.3 * high;
      if (!again) line.push(next);
    }
  });
  return line;
}
