const TYPING =
  "input, textarea, select, [contenteditable], [role=dialog], [role=alertdialog], [role=menu], [role=listbox], [role=combobox]";

/** The key, unless it was meant for whatever has the focus. */
export function pageKey(event: KeyboardEvent) {
  if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
  const target = event.target as HTMLElement;
  if (target.closest(TYPING)) return;
  const key = event.key.toLowerCase();
  if ((key === " " || key === "enter") && target.closest("button, a")) return;
  // Sliders and boxes have their own arrow keys.
  if (key.startsWith("arrow") && target.closest("[role=slider], [data-arrows]")) return;
  return key;
}
