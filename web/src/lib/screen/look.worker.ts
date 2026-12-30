import type { ScreenLine } from "@/lib/api";
import { FULL_SCREEN, loadFlinch } from "../find/flinch";
import { place } from "./place";

export type LookMessage = { id: number } & ({ lines: ScreenLine[] } | { failed: string });

// It starts loading as soon as the worker does.
const loading = loadFlinch(false);
loading.catch(() => {});

onmessage = async ({ data: { id, picture } }: MessageEvent<{ id: number; picture: ImageBitmap }>) => {
  const tell = (message: LookMessage) => postMessage(message);
  try {
    const { width, height } = picture;
    const paper = new OffscreenCanvas(width, height);
    paper.getContext("2d", { willReadFrequently: true, alpha: false })!.drawImage(picture, 0, 0);
    picture.close();
    const { lines } = await (await loading)(paper, FULL_SCREEN);
    tell({ id, lines: lines.flatMap((line) => place(line, 0, width, height)) });
  } catch (error) {
    tell({ id, failed: String(error) });
  }
};
