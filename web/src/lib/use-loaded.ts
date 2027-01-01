import { useSyncExternalStore } from "react";

const noChange = () => () => {};

/**
 * False until the page's code has loaded. Before that, the browser sends a form by itself,
 * with what was typed in the address. A form with a password waits for this.
 */
export function useLoaded() {
  return useSyncExternalStore(
    noChange,
    () => true,
    () => false,
  );
}
