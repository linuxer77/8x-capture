"use client";

import { useSyncExternalStore } from "react";

const listeners = new Set<() => void>();
// For a browser that won't keep anything: it lasts as long as the page.
const unkept = new Map<string, string>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

function read(key: string) {
  try {
    return localStorage.getItem(key) ?? unkept.get(key);
  } catch {
    return unkept.get(key);
  }
}

/** How someone likes to see a page, kept in this browser. */
export function useKept<T extends string>(key: string, options: readonly [T, ...T[]]) {
  const value = useSyncExternalStore(
    subscribe,
    () => options.find((option) => option === read(key)) ?? options[0],
    () => options[0],
  );
  function keep(next: T) {
    unkept.set(key, next);
    try {
      localStorage.setItem(key, next);
    } catch {
      // It's in `unkept`.
    }
    listeners.forEach((listener) => listener());
  }
  return [value, keep] as const;
}
