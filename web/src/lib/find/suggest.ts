import { type Edits, type Mask, SHORTEST } from "../edits";
import type { Seen } from "./find.worker";
import { type Box, boxOf } from "./flinch";
import type { Kind } from "./rules";

/** One private detail, and the boxes that hide it wherever and whenever it's on screen. */
export type Found = { id: string; kind: Kind | "code"; text: string; masks: Mask[] };

type Secret = { kind: Found["kind"]; text: string; plain: string; places: Box[][] };
type Piece = { box: Box; start: number; end: number };

/** It's kept hidden when it can't be read for this long and then is, in the same place. */
const LONGEST_GAP = 2;
/** A box may grow this much to follow something that moves, before a new one starts. */
const MOST_GROWTH = 4;

export function suggest(seen: Seen[], width: number, height: number, duration: number): Found[] {
  const secrets: Secret[] = [];
  const moves = seen.map((one, index) => (index ? moveOf(seen[index - 1], one) : STILL));
  const add = (index: number, kind: Secret["kind"], text: string, box: Box) => {
    const plain = plainOf(text);
    // Half behind something else it can read very differently, but it's where it should be.
    const carriesOn = ({ plain: before, places }: Secret) =>
      places[index - 1]?.some((old) => [STILL, moves[index]].some((move) => overlap(moved(old, move), box) > 0.6)) &&
      changes(before, plain, 0.6) <= before.length * 0.6;
    let secret = secrets.find((other) => isSame(other, kind, plain));
    if (kind !== "code") secret ??= secrets.find(carriesOn);
    if (!secret) {
      secret = { kind, text, plain, places: seen.map(() => []) };
      secrets.push(secret);
    }
    if (secret.kind === "other") secret.kind = kind;
    if (!secret.places[index].some((other) => overlap(other, box) > 0.5)) secret.places[index].push(box);
  };
  seen.forEach(({ lines, codes }, index) => {
    for (const line of lines) {
      for (const span of line.spans) {
        const text = line.text.slice(span.from, span.to).trim();
        if (text) add(index, span.kind, text, boxOf(line, span));
      }
    }
    for (const box of codes) add(index, "code", "QR code", box);
  });
  // Something found once is private every other time it's on screen too.
  seen.forEach(({ lines }, index) => {
    for (const line of lines) {
      for (const secret of secrets) {
        const span = secret.kind !== "code" && secret.plain.length >= 6 && findIn(line.text, secret.plain);
        if (!span) continue;
        const box = boxOf(line, span);
        if (!secret.places[index].some((other) => overlap(other, box) > 0.5)) secret.places[index].push(box);
      }
    }
  });

  return secrets.map(({ kind, text, places }) => {
    const id = crypto.randomUUID();
    const masks = trails(seen, places, moves, height, duration)
      .flatMap(merge)
      .map(({ box: [x, y, w, h], start, end }): Mask => {
        const [left, top] = [Math.max(0, x / width), Math.max(0, y / height)];
        const from = Math.min(start, Math.max(0, duration - SHORTEST));
        return {
          ...{ id: crypto.randomUUID(), group: id, kind: "box", x: left, y: top },
          width: Math.min(1, (x + w) / width) - left,
          height: Math.min(1, (y + h) / height) - top,
          start: from,
          end: Math.min(duration, Math.max(end, from + SHORTEST)),
        };
      });
    return { id, kind, text, masks };
  });
}

/** Leaves out what's already hidden by the person's own boxes. */
export function notHidden(found: Found[], { masks }: Edits) {
  const hides = (own: Mask, mask: Mask) =>
    own.kind !== "highlight" &&
    own.start <= mask.start + 0.05 &&
    own.end >= mask.end - 0.05 &&
    own.x <= mask.x + 0.005 &&
    own.y <= mask.y + 0.005 &&
    own.x + own.width >= mask.x + mask.width - 0.005 &&
    own.y + own.height >= mask.y + mask.height - 0.005;
  return found
    .map((one) => ({ ...one, masks: one.masks.filter((mask) => !masks.some((own) => hides(own, mask))) }))
    .filter((one) => one.masks.length);
}

/** Follows each copy of a detail through the video. */
function trails(seen: Seen[], places: Box[][], moves: Move[], height: number, duration: number) {
  type Trail = { last: number; box: Box; pieces: Piece[] };
  const all: Trail[] = [];
  places.forEach((boxes, index) => {
    const { from, until } = seen[index];
    const before = index ? seen[index - 1].until : 0;
    const after = seen[index + 1]?.from ?? duration;
    const taken = new Set<object>();
    for (const box of boxes) {
      const near = all
        .filter((trail) => {
          if (taken.has(trail) || trail.last === index) return false;
          if (trail.last === index - 1) return Math.abs(trail.box[1] - box[1]) < height / 3 && Math.abs(trail.box[0] - box[0]) < height / 3;
          return from - seen[trail.last].until <= LONGEST_GAP && distance(trail.box, box) < box[3];
        })
        .sort((a, b) => distance(a.box, box) - distance(b.box, box))[0];
      const trail: Trail = near ?? { last: index, box, pieces: [] };
      // It moved between two looks, so everything it may have passed over is covered.
      if (near) {
        // Up to here the last box was held in case it had gone.
        trail.pieces.pop();
        trail.pieces.push({ box: around(near.box, box), start: seen[near.last].until, end: from });
      } else {
        all.push(trail);
        // It may have come in from further along the way everything else moved.
        const [dx, dy] = moves[index];
        trail.pieces.push({ box: around(box, moved(box, [-dx, -dy])), start: before, end: from });
      }
      trail.pieces.push({ box, start: from, end: until }, { box: around(box, moved(box, moves[index + 1] ?? STILL)), start: until, end: after });
      Object.assign(trail, { last: index, box });
      taken.add(trail);
    }
  });
  return all.map(({ pieces }) => pieces);
}

function merge(pieces: Piece[]) {
  const merged: (Piece & { least: number })[] = [];
  for (const piece of pieces) {
    const last = merged.at(-1);
    const least = Math.min(last?.least ?? Infinity, area(piece.box));
    const both = last && around(last.box, piece.box);
    if (last && both && area(both) <= MOST_GROWTH * least) {
      Object.assign(last, { box: both, least, end: Math.max(last.end, piece.end) });
    } else merged.push({ ...piece, least: area(piece.box) });
  }
  return merged;
}

type Move = [dx: number, dy: number];
const STILL: Move = [0, 0];
const moved = ([x, y, w, h]: Box, [dx, dy]: Move): Box => [x + dx, y + dy, w, h];

/** How far the page scrolled between two looks, from the lines that are in both. */
function moveOf(a: Seen, b: Seen): Move {
  const before = new Map(a.lines.map((line) => [plainOf(line.text), line.box]));
  const all = b.lines.flatMap(({ text, box }): Move[] => {
    const plain = plainOf(text);
    const old = plain.length >= 5 ? before.get(plain) : undefined;
    if (!old) return [];
    const move: Move = [box[0] - old[0], box[1] - old[1]];
    return Math.hypot(...move) > 3 ? [move] : [];
  });
  if (all.length < 2) return STILL;
  const middle = (values: number[]) => values.sort((a, b) => a - b)[Math.floor(values.length / 2)];
  return [middle(all.map(([dx]) => dx)), middle(all.map(([, dy]) => dy))];
}

const area = ([, , w, h]: Box) => w * h;
const distance = (a: Box, b: Box) => Math.hypot(a[0] - b[0], a[1] - b[1]);

function around([ax, ay, aw, ah]: Box, [bx, by, bw, bh]: Box): Box {
  const [x, y] = [Math.min(ax, bx), Math.min(ay, by)];
  return [x, y, Math.max(ax + aw, bx + bw) - x, Math.max(ay + ah, by + bh) - y];
}

/** How much of the smaller one is inside the other. */
function overlap(a: Box, b: Box) {
  const w = Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0]);
  const h = Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]);
  return w <= 0 || h <= 0 ? 0 : (w * h) / Math.min(area(a), area(b));
}

const letters = /[\p{L}\p{N}]/u;
const plainOf = (text: string) => [...text.toLowerCase()].filter((letter) => letters.test(letter)).join("");

function isSame(secret: Secret, kind: Secret["kind"], plain: string) {
  if ((secret.kind === "code") !== (kind === "code")) return false;
  if (kind === "code" || secret.plain === plain) return true;
  const [short, long] = [secret.plain, plain].sort((a, b) => a.length - b.length);
  if (short.length < 6) return false;
  // The same words can be read a little differently from one moment to the next.
  const part = short === plain ? 0 : 0.7;
  return (short.length >= 8 && short.length >= long.length * part && long.includes(short)) || changes(short, long) <= long.length * 0.2;
}

function findIn(text: string, plain: string) {
  const kept = [...text].flatMap((letter, at) => (letters.test(letter) ? [{ letter: letter.toLowerCase(), at }] : []));
  const whole = kept.map(({ letter }) => letter).join("");
  const from = whole.indexOf(plain);
  if (from >= 0) return { from: kept[from].at, to: kept[from + plain.length - 1].at + 1 };
  if (whole.length && changes(whole, plain) <= plain.length * 0.2) return { from: 0, to: text.length };
}

/** How many letters have to change to turn one into the other. */
function changes(a: string, b: string, most = 0.2) {
  if (Math.abs(a.length - b.length) > b.length * most) return Infinity;
  let row = Array.from({ length: b.length + 1 }, (_, at) => at);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    row = next;
  }
  return row[b.length];
}
