import { type Camera, type Drawing, type Edits, type Mask, pictureTime } from "./edits";

type Paper = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
export type Face = { source: CanvasImageSource; width: number; height: number };

/** A mask covers any frame it touches, so nothing shows for one frame at its ends. */
const MARGIN = 1 / 30;
/** The side of one blurred patch, as a share of the picture's width. Taller than a heading. */
const PATCH = 0.03;
const MOST_PATCHES = 12;
const DIM = 0.6;
/** Video is stored in blocks of this many pixels. An edge just inside one can smear into a line down the picture. */
const BLOCK = 4;

/** A frozen picture keeps what was hidden in it, however long it's held. */
export const masksAt = (edits: Edits, time: number) => {
  const moments = [time, pictureTime(edits, time)];
  return edits.masks.filter(({ start, end }) => moments.some((at) => at >= start - MARGIN && at <= end + MARGIN));
};

/** The drawings on screen at a moment, as far as they had been drawn by then. */
export const drawingsAt = (drawings: Drawing[], time: number) =>
  drawings.flatMap((drawing) => {
    if (drawing.end !== undefined && time >= drawing.end) return [];
    const points = drawing.points.filter(([, , at]) => at <= time + 0.001);
    return points.length ? [{ ...drawing, points }] : [];
  });

/**
 * Draws one finished frame. `screen` is the picture from `pictureTime`. The preview and
 * the exported video both use this, which is what makes them match.
 */
export function makePainter() {
  const small = new OffscreenCanvas(1, 1).getContext("2d")!;
  const copy = new OffscreenCanvas(1, 1).getContext("2d")!;

  function hide(paper: Paper, mask: Mask, width: number, height: number) {
    const [x, y, w, h] = pixels(mask, width, height);
    if (w <= 0 || h <= 0) return;
    if (mask.kind === "box") {
      paper.fillStyle = "#18181b";
      paper.fillRect(x, y, w, h);
      return;
    }
    // Shrunk to a few pixels and stretched back. The detail is thrown away
    // here, so there's nothing left in the video to sharpen.
    const patches = (side: number) => Math.min(MOST_PATCHES, Math.max(1, Math.round(side / (width * PATCH))));
    const [across, down] = [patches(w), patches(h)];
    small.canvas.width = across;
    small.canvas.height = down;
    small.imageSmoothingQuality = "high";
    small.drawImage(paper.canvas, x, y, w, h, 0, 0, across, down);
    paper.imageSmoothingEnabled = true;
    paper.drawImage(small.canvas, 0, 0, across, down, x, y, w, h);
  }

  function dimAround(paper: Paper, masks: Mask[], width: number, height: number) {
    copy.canvas.width = width;
    copy.canvas.height = height;
    copy.drawImage(paper.canvas, 0, 0);
    paper.fillStyle = `rgb(0 0 0 / ${DIM})`;
    paper.fillRect(0, 0, width, height);
    for (const mask of masks) {
      const [x, y, w, h] = pixels(mask, width, height);
      if (w > 0 && h > 0) paper.drawImage(copy.canvas, x, y, w, h, x, y, w, h);
    }
  }

  return function paint(paper: Paper, edits: Edits, time: number, screen: CanvasImageSource, face?: Face) {
    const { width, height } = paper.canvas;
    paper.drawImage(screen, 0, 0, width, height);
    const masks = masksAt(edits, time);
    for (const mask of masks) if (mask.kind !== "highlight") hide(paper, mask, width, height);
    const bright = masks.filter(({ kind }) => kind === "highlight");
    if (bright.length) dimAround(paper, bright, width, height);
    if (face && edits.camera.shown) drawFace(paper, edits.camera, face, width, height);
    paintDrawings(paper, drawingsAt(edits.drawings, time));
  };
}

export function paintDrawings(paper: Paper, drawings: Drawing[]) {
  const { width, height } = paper.canvas;
  const thick = Math.max(2, width * 0.005);
  paper.save();
  paper.lineWidth = thick;
  paper.lineCap = paper.lineJoin = "round";
  for (const { tool, color, points } of drawings) {
    const path = points.map(([x, y]) => [x * width, y * height]);
    const [[fromX, fromY], [toX, toY]] = [path[0], path[path.length - 1]];
    paper.strokeStyle = color;
    paper.beginPath();
    if (tool === "box") {
      paper.rect(fromX, fromY, toX - fromX, toY - fromY);
    } else if (tool === "arrow") {
      const angle = Math.atan2(toY - fromY, toX - fromX);
      const head = Math.min(thick * 5, Math.hypot(toX - fromX, toY - fromY));
      paper.moveTo(fromX, fromY);
      paper.lineTo(toX, toY);
      for (const side of [-0.5, 0.5]) {
        paper.moveTo(toX, toY);
        paper.lineTo(toX - head * Math.cos(angle + side), toY - head * Math.sin(angle + side));
      }
    } else {
      paper.moveTo(fromX, fromY);
      // Through the middle of each step, which smooths out the corners.
      for (let i = 1; i < path.length - 1; i++) {
        const [[x, y], [nextX, nextY]] = [path[i], path[i + 1]];
        paper.quadraticCurveTo(x, y, (x + nextX) / 2, (y + nextY) / 2);
      }
      paper.lineTo(toX, toY);
    }
    paper.stroke();
  }
  paper.restore();
}

/** The finished video's size: no longer than 1920 on a side, and even, as H.264 needs. */
export function outputSize(width: number, height: number) {
  const scale = Math.min(1, 1920 / Math.max(width, height));
  const even = (side: number) => Math.max(16, 2 * Math.round((side * scale) / 2));
  return { width: even(width), height: even(height) };
}

/** Whole blocks, rounded outwards, so that an edge never shows through. */
function pixels({ x, y, width: w, height: h }: Mask, width: number, height: number) {
  const left = Math.max(0, Math.floor((x * width) / BLOCK) * BLOCK);
  const top = Math.max(0, Math.floor((y * height) / BLOCK) * BLOCK);
  const right = Math.min(width, Math.ceil(((x + w) * width) / BLOCK) * BLOCK);
  const bottom = Math.min(height, Math.ceil(((y + h) * height) / BLOCK) * BLOCK);
  return [left, top, right - left, bottom - top];
}

/** Where the camera goes, in pixels. */
export function faceBox({ x, y, size }: Camera, width: number, height: number) {
  const side = Math.min(size * width, height * 0.9);
  const gap = Math.min(0.025 * width, (height - side) / 2);
  return {
    side,
    left: gap + x * (width - side - 2 * gap),
    top: gap + y * (height - side - 2 * gap),
    roomX: width - side - 2 * gap,
    roomY: height - side - 2 * gap,
  };
}

function drawFace(paper: Paper, camera: Camera, face: Face, width: number, height: number) {
  const { side, left, top } = faceBox(camera, width, height);
  const crop = Math.min(face.width, face.height);
  paper.save();
  paper.beginPath();
  paper.arc(left + side / 2, top + side / 2, side / 2, 0, 2 * Math.PI);
  paper.clip();
  paper.drawImage(face.source, (face.width - crop) / 2, (face.height - crop) / 2, crop, crop, left, top, side, side);
  paper.restore();
}
