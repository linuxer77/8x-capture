"use client";

import { Check, Link2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Button, type variants } from "@/components/button";

type CopyLinkProps = { shareId: string; variant?: keyof typeof variants };

export function CopyLink({ shareId, variant }: CopyLinkProps) {
  const [result, setResult] = useState<"copied" | "failed">();

  useEffect(() => {
    if (!result) return;
    const timer = setTimeout(() => setResult(undefined), 2500);
    return () => clearTimeout(timer);
  }, [result]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(`${location.origin}/v/${shareId}`);
      setResult("copied");
    } catch {
      setResult("failed");
    }
  }

  const Icon = result === "copied" ? Check : Link2;
  return (
    <Button variant={variant} onClick={() => void copy()} aria-live="polite">
      <Icon aria-hidden size={16} strokeWidth={1.5} />
      {result === "copied" ? "Link copied" : result === "failed" ? "Couldn’t copy" : "Copy link"}
    </Button>
  );
}
