"use client";

import { Switch, SwitchThumb } from "@ui-sdk/react/switch";

type ToggleProps = { checked: boolean; onChange: (checked: boolean) => void; id?: string };

/** Goes inside a `<label>`, or has the `id` that one points to. That gives it its name. */
export function Toggle({ checked, onChange, id }: ToggleProps) {
  return (
    <Switch
      id={id}
      checked={checked}
      onCheckedChange={onChange}
      className="group flex h-6 w-10 shrink-0 items-center rounded-full bg-raised px-1 ring-1 ring-inset ring-control-line data-checked:[background:var(--spectrum)] data-checked:ring-0"
    >
      <SwitchThumb className="size-4 rounded-full bg-text-2 transition-transform duration-(--dur-fast) ease-out group-data-checked:translate-x-4 group-data-checked:bg-white motion-reduce:transition-none" />
    </Switch>
  );
}
