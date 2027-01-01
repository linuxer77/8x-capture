"use client";

import { CheckIcon, CopyIcon } from "@phosphor-icons/react/ssr";
import { useEffect, useState } from "react";
import { Button, type variants } from "@/components/button";

type CopyTextProps = { text: string | (() => string); variant?: keyof typeof variants; children: string };

export function CopyText({ text, variant, children }: CopyTextProps) {
  const [result, setResult] = useState<"yes" | "no">();

  useEffect(() => {
    if (!result) return;
    const timer = setTimeout(() => setResult(undefined), 2500);
    return () => clearTimeout(timer);
  }, [result]);

  async function copy() {
    const value = typeof text === "string" ? text : text();
    setResult(await navigator.clipboard.writeText(value).then(() => "yes" as const, () => "no" as const));
  }

  const Icon = result === "yes" ? CheckIcon : CopyIcon;
  return (
    <Button variant={variant} onClick={() => void copy()} aria-live="polite">
      <Icon aria-hidden size={16} />
      {/* The button keeps its width, so what's beside it doesn't jump. */}
      <span className="grid text-left *:[grid-area:1/1]">
        <span className={result ? "invisible" : undefined}>{children}</span>
        {result && <span>{result === "yes" ? "Copied" : "Couldn’t copy"}</span>}
      </span>
    </Button>
  );
}
