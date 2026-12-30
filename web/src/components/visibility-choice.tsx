"use client";

import { KeyRound, Link2, Lock } from "lucide-react";
import { Choice } from "@/components/choice";
import type { Visibility } from "@/lib/api";

export const visibilityLabels: Record<Visibility, string> = {
  link: "Anyone with the link",
  password: "Link and password",
  private: "Only you",
};

const icons = { link: Link2, password: KeyRound, private: Lock };

export function VisibilityIcon({ value }: { value: Visibility }) {
  const Icon = icons[value];
  return <Icon aria-hidden size={16} strokeWidth={1.5} className="shrink-0 text-text-2" />;
}

type VisibilityChoiceProps = { value: Visibility; onChange: (value: Visibility) => void };

/** Before a video is shared. A password can be set once it is. */
export function VisibilityChoice({ value, onChange }: VisibilityChoiceProps) {
  return (
    <Choice
      label="Who can watch"
      value={value}
      onChange={onChange}
      icon={<VisibilityIcon value={value} />}
      items={(["link", "private"] as const).map((value) => ({ value, label: visibilityLabels[value] }))}
    />
  );
}
