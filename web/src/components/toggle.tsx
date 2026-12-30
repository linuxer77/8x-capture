"use client";

import { Switch, SwitchThumb } from "@ui-sdk/react/switch";

type ToggleProps = { checked: boolean; onChange: (checked: boolean) => void };

/** Goes inside a `<label>`, which gives it its name. */
export function Toggle({ checked, onChange }: ToggleProps) {
  return (
    <Switch
      checked={checked}
      onCheckedChange={onChange}
      className="group flex h-6 w-10 shrink-0 items-center rounded-full bg-raised px-1 ring-1 ring-inset ring-control-line transition-colors duration-(--dur-fast) data-checked:bg-text data-checked:ring-text"
    >
      <SwitchThumb className="size-4 rounded-full bg-text-2 transition-transform duration-(--dur-fast) ease-out group-data-checked:translate-x-4 group-data-checked:bg-canvas motion-reduce:transition-none" />
    </Switch>
  );
}
