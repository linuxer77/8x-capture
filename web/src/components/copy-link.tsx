"use client";

import { CheckIcon, LinkSimpleIcon } from "@phosphor-icons/react/ssr";
import { useEffect, useState } from "react";
import { Button, type variants } from "@/components/button";

type CopyLinkProps = {
  shareId: string;
  variant?: keyof typeof variants;
  /** Where there's only room for the picture of it. */
  small?: boolean;
};

export function CopyLink({ shareId, variant, small }: CopyLinkProps) {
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

  const Icon = result === "copied" ? CheckIcon : LinkSimpleIcon;
  const text = result === "copied" ? "Link copied" : result === "failed" ? "Couldn’t copy" : "Copy link";
  return (
    <Button
      variant={small ? "bare" : variant}
      title={small ? text : undefined}
      onClick={() => void copy()}
      aria-live="polite"
      className={small && result === "copied" ? "text-success!" : ""}
    >
      <Icon aria-hidden size={16} />
      <span className={small ? "sr-only" : undefined}>{text}</span>
    </Button>
  );
}
