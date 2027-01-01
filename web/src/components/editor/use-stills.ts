import { useEffect, useState } from "react";
import type { Freeze } from "@/lib/edits";

/** The picture at the start of each freeze, by its time, for the preview to hold. */
export function useStills(screen: string, freezes: Freeze[]) {
  const [stills, setStills] = useState<ReadonlyMap<number, ImageBitmap>>(new Map());
  const times = freezes.map(({ start }) => start).join();

  useEffect(() => {
    if (!times) return;
    let current = true;
    const video = document.createElement("video");
    video.muted = true;
    video.preload = "auto";
    const found = new Map<number, ImageBitmap>();
    const wait = (event: string) =>
      new Promise<void>((resolve, reject) => {
        video.addEventListener(event, () => resolve(), { once: true });
        video.addEventListener("error", () => reject(video.error), { once: true });
      });
    async function load() {
      const loaded = wait("loadeddata");
      video.src = screen;
      await loaded;
      for (const time of times.split(",").map(Number)) {
        const moved = wait("seeked");
        video.currentTime = time;
        await moved;
        if (!current) return;
        found.set(time, await createImageBitmap(video));
      }
      if (current) setStills(new Map(found));
    }
    load().catch((error) => current && console.error("A frozen picture couldn't be read:", error));
    return () => {
      current = false;
      video.removeAttribute("src");
      video.load();
      found.forEach((still) => still.close());
    };
  }, [screen, times]);

  return stills;
}
