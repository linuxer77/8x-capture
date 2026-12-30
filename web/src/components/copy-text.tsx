"use client";

import { Check, Copy } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/button";

export function CopyText({ text, children }: { text: string | (() => string); children: string }) {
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

  const Icon = result === "yes" ? Check : Copy;
  return (
    <Button onClick={() => void copy()} aria-live="polite">
      <Icon aria-hidden size={16} strokeWidth={1.5} />
      {result === "yes" ? "Copied" : result === "no" ? "Couldn’t copy" : children}
    </Button>
  );
}
