import { useSyncExternalStore } from "react";

const narrow = "(width < 48rem)";

function subscribe(listener: () => void) {
  const query = matchMedia(narrow);
  query.addEventListener("change", listener);
  return () => query.removeEventListener("change", listener);
}

/** Where the sidebar covers the page. The same width as Tailwind's `md`. */
export function useIsMobile() {
  return useSyncExternalStore(
    subscribe,
    () => matchMedia(narrow).matches,
    () => false,
  );
}
