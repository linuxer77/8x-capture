import { type RefObject, useRef } from "react";

/**
 * Some graphics chips give up on a film halfway, which leaves a black box.
 * Loading it again brings the first picture back, and it gets one more try.
 */
export function useRecover(video: RefObject<HTMLVideoElement | null>, wanted: () => boolean) {
  const retried = useRef(false);
  return () => {
    const now = video.current;
    if (!now) return;
    now.load();
    if (!retried.current && wanted()) now.play().catch(() => {});
    retried.current = true;
  };
}
