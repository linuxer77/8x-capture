"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/react/select";
import { Check, ChevronDown } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/button";
import { OFF, type useDevice } from "@/lib/recorder/use-device";

type DeviceRowProps = {
  label: "Microphone" | "Camera";
  device: ReturnType<typeof useDevice>;
  /** Shown beside the label while the device is on. */
  live?: ReactNode;
  /** Something the person should know about a device that's on. */
  warning?: string;
};

export function DeviceRow({ label, device, live, warning }: DeviceRowProps) {
  const { state, choices, selected, choose, turnOn } = device;
  const name = label.toLowerCase();
  const items = [{ value: OFF, label: "Off" }, ...choices.map(({ id, label }) => ({ value: id, label }))];
  const message =
    state === "blocked"
      ? `Your browser is blocking the ${name}. Click the icon at the left of the address bar to allow it. You can also record without it.`
      : (device.problem ?? warning);

  return (
    <div className="py-4">
      {state === "ready" ? (
        <Select items={items} value={selected} onValueChange={(value) => void choose(value as string)}>
          <div className="mb-2 flex min-h-[1.125rem] items-center justify-between gap-4">
            <SelectLabel className="text-small">{label}</SelectLabel>
            {live}
          </div>
          <SelectTrigger className="press flex h-10 w-full items-center justify-between gap-3 rounded-control bg-surface px-3 text-left ring-1 ring-inset ring-control-line hover:ring-text-2 pointer-coarse:h-11">
            <SelectValue className="truncate" />
            <ChevronDown aria-hidden size={16} strokeWidth={1.5} className="shrink-0 text-text-2" />
          </SelectTrigger>
          <SelectContent className="popup z-10 max-h-72 w-(--anchor-width) overflow-y-auto rounded-control bg-raised p-1 shadow-[0_16px_48px_rgb(0_0_0/0.6)] ring-1 ring-line-strong">
            {items.map((item) => (
              <SelectItem
                key={item.value}
                value={item.value}
                className="flex min-h-9 cursor-default items-center justify-between gap-3 rounded-small px-2 py-1.5 outline-none data-highlighted:bg-line-strong pointer-coarse:min-h-11"
              >
                <span className="min-w-0 wrap-anywhere">{item.label}</span>
                <SelectItemIndicator>
                  <Check aria-hidden size={16} strokeWidth={1.5} />
                </SelectItemIndicator>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : (
        <div className="flex min-h-10 items-center justify-between gap-4">
          <span>
            <span className="text-small">{label}</span>
            <span className="ml-3 text-small font-normal text-text-2">{state === "blocked" ? "Blocked" : "Off"}</span>
          </span>
          {(state === "unasked" || state === "asking") && (
            <Button onClick={() => void turnOn()} aria-disabled={state === "asking"}>
              {state === "asking" ? "Waiting for you to allow it…" : `Turn on ${name}`}
            </Button>
          )}
        </div>
      )}
      <p role="status" className={message ? "mt-2 text-small text-warning" : "sr-only"}>
        {message}
      </p>
    </div>
  );
}
