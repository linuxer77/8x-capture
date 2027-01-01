/** One tab in a line of them, as a link or as a button. What's open has a line of light under it. */
export const tab =
  "relative flex h-11 shrink-0 items-center gap-2 font-medium text-text-2 transition-colors duration-(--dur-fast) hover:text-text aria-[current=page]:text-text aria-selected:text-text aria-[current=page]:after:prism-line aria-selected:after:prism-line after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:rounded-full";
export const tabs = "-mb-px flex gap-6 overflow-x-auto overflow-y-hidden pb-px [scrollbar-width:none]";
export const tabCount = "font-mono text-small text-text-2 tabular-nums";
