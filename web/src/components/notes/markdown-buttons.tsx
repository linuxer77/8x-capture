"use client";

import { CheckIcon, CopyIcon, FileArrowDownIcon } from "@phosphor-icons/react/ssr";
import { useEffect, useState } from "react";
import { Button } from "@/components/button";

/** Copies text as Markdown, or saves it as a file. `name` becomes the file's name. */
export function MarkdownButtons({ name, write }: { name: string; write: () => string }) {
  const [copied, setCopied] = useState<"yes" | "no">();

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(undefined), 2500);
    return () => clearTimeout(timer);
  }, [copied]);

  async function copy() {
    setCopied(await navigator.clipboard.writeText(write()).then(() => "yes" as const, () => "no" as const));
  }

  function save() {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([write()], { type: "text/markdown" }));
    link.download = `${name.replace(/[\\/:*?"<>|]+/g, "-")}.md`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
  }

  const Icon = copied === "yes" ? CheckIcon : CopyIcon;
  return (
    <>
      <Button onClick={() => void copy()} aria-live="polite">
        <Icon aria-hidden size={16} />
        {copied === "yes" ? "Copied" : copied === "no" ? "Couldn’t copy" : "Copy as Markdown"}
      </Button>
      <Button onClick={save}>
        <FileArrowDownIcon aria-hidden size={16} />
        Download .md
      </Button>
    </>
  );
}
