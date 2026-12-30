"use client";

import { Link2, Lock } from "lucide-react";
import { Choice } from "@/components/choice";
import type { Visibility } from "@/lib/api";

export const visibilityLabels: Record<Visibility, string> = {
  link: "Anyone with the link",
  private: "Only you",
};

export function VisibilityIcon({ value }: { value: Visibility }) {
  const Icon = value === "link" ? Link2 : Lock;
  return <Icon aria-hidden size={16} strokeWidth={1.5} className="shrink-0 text-text-2" />;
}

type VisibilityChoiceProps = { value: Visibility; onChange: (value: Visibility) => void; disabled?: boolean };

export function VisibilityChoice({ value, onChange, disabled }: VisibilityChoiceProps) {
  return (
    <Choice
      label="Who can watch"
      value={value}
      onChange={onChange}
      disabled={disabled}
      icon={<VisibilityIcon value={value} />}
      items={(["link", "private"] as const).map((value) => ({ value, label: visibilityLabels[value] }))}
    />
  );
}
