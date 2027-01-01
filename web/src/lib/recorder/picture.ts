/** The video's picture, unless it has none yet or it's all black. */
export function copyOf(video: HTMLVideoElement, page = document) {
  if (video.readyState < 2 || !video.videoWidth) return;
  const canvas = page.createElement("canvas");
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  canvas.getContext("2d")!.drawImage(video, 0, 0);
  const small = page.createElement("canvas");
  small.width = small.height = 32;
  const paper = small.getContext("2d")!;
  paper.drawImage(canvas, 0, 0, 32, 32);
  const { data } = paper.getImageData(0, 0, 32, 32);
  return data.some((value, at) => at % 4 !== 3 && value > 4) ? canvas : undefined;
}

export type Before = {
  picture: HTMLCanvasElement;
  /** When in the recording, in seconds. */
  at: number;
};

const EVERY_MS = 1000;
/** By then, a newer picture could already have our page in it. */
const LEAVING_MS = 400;

/**
 * Remembers how the recorded screen looked just before someone came back to our page.
 * A live picture of the whole screen would only show our page, inside itself.
 */
export function lookBack(video: HTMLVideoElement, seconds: () => number) {
  let before: Before | undefined;
  /** The last two, newest first. */
  let taken: (Before & { madeAt: number })[] = [];
  let timer: ReturnType<typeof setInterval> | undefined;
  let leftAt = 0;

  const take = () => {
    const picture = copyOf(video);
    if (picture) taken = [{ picture, at: seconds(), madeAt: performance.now() }, ...taken.slice(0, 1)];
  };
  const leave = () => {
    if (timer) return;
    taken = [];
    leftAt = performance.now();
    timer = setInterval(take, EVERY_MS);
  };
  const comeBack = () => {
    if (!timer || document.hidden) return;
    clearInterval(timer);
    timer = undefined;
    // Timers can sleep in a hidden tab. Then the picture from right now is closer.
    const now = performance.now();
    // Too short for a new picture, which would have our page in it.
    if (before && !taken.length && now - leftAt < EVERY_MS * 1.5) return;
    const good = ({ madeAt }: { madeAt: number }) => now - madeAt > LEAVING_MS && now - madeAt < EVERY_MS * 3;
    if (!taken.some(good)) take();
    before = taken.find(good) ?? taken[0] ?? before;
  };
  const change = () => (document.hidden ? leave() : comeBack());

  window.addEventListener("blur", leave);
  window.addEventListener("focus", comeBack);
  document.addEventListener("visibilitychange", change);
  if (document.hidden || !document.hasFocus()) leave();
  return {
    get: () => before,
    end() {
      clearInterval(timer);
      window.removeEventListener("blur", leave);
      window.removeEventListener("focus", comeBack);
      document.removeEventListener("visibilitychange", change);
    },
  };
}
