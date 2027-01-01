"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/react/select";
import { CaretDownIcon, CheckIcon } from "@phosphor-icons/react/ssr";
import type { ReactNode } from "react";

type ChoiceProps<T extends string> = {
  label: string;
  value: T;
  items: { value: T; label: string }[];
  onChange: (value: T) => void;
  icon?: ReactNode;
  /** Without a border, for use inside a row of quiet controls. */
  quiet?: boolean;
  /** A value at the end of a line, which can be changed. */
  plain?: boolean;
  disabled?: boolean;
};

export function Choice<T extends string>({ label, value, items, onChange, icon, quiet, plain, disabled }: ChoiceProps<T>) {
  return (
    <Select items={items} value={value} disabled={disabled} onValueChange={(next) => onChange(next as T)}>
      <SelectTrigger
        aria-label={label}
        className={`press flex max-w-full items-center gap-2 rounded-control text-left whitespace-nowrap pointer-coarse:h-11 ${
          plain
            ? "relative left-2 h-8 min-w-0 gap-1.5 px-2 hover:bg-raised"
            : quiet
              ? "h-10 px-3 font-mono text-small hover:bg-raised"
              : "h-10 bg-surface px-3 ring-1 ring-inset ring-control-line hover:ring-text-2"
        }`}
      >
        {icon}
        <SelectValue className="min-w-0 truncate" />
        {!quiet && <CaretDownIcon aria-hidden size={plain ? 14 : 16} className="ml-auto shrink-0 text-text-2" />}
      </SelectTrigger>
      <SelectContent className="popup z-40 max-h-72 max-w-[calc(100vw-2rem)] min-w-(--anchor-width) overflow-y-auto rounded-control bg-raised p-1 shadow-[0_16px_48px_rgb(0_0_0/0.6)] ring-1 ring-line-strong">
        {items.map((item) => (
          <SelectItem
            key={item.value}
            value={item.value}
            className="flex min-h-9 cursor-default items-center justify-between gap-3 rounded-small px-2 py-1.5 wrap-anywhere outline-none data-highlighted:bg-line-strong pointer-coarse:min-h-11"
          >
            {item.label}
            <SelectItemIndicator>
              <CheckIcon aria-hidden size={16} />
            </SelectItemIndicator>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
