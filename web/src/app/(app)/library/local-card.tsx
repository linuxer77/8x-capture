"use client";

import { Menu, MenuContent, MenuItem, MenuTrigger } from "@ui-sdk/react/menu";
import { DotsThreeIcon, LaptopIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@/components/button";
import { ConfirmDelete } from "@/components/delete-recording";
import { item, menu } from "@/components/menu";
import { when } from "@/lib/format";
import { stillOf } from "@/lib/recorder/still";
import type { LocalRecording } from "@/lib/recorder/store";
import { Card, type View } from "./card";

/** A recording that's in this browser. */
export function LocalCard({ recording, view }: { recording: LocalRecording; view: View }) {
  const [deleting, setDeleting] = useState(false);
  const from = when(recording.startedAt);
  const title = recording.title ?? `Recording from ${from}`;
  const href = `/edit/${recording.id}` as const;
  return (
    <Card
      view={view}
      href={href}
      title={title}
      durationMs={recording.durationMs}
      picture={<Still recording={recording} />}
      details={
        <span className="flex items-center gap-1.5">
          <LaptopIcon aria-hidden size={16} weight="duotone" className="shrink-0" />
          {recording.shared?.ready ? "Original of a shared video" : "Only on this computer"}
        </span>
      }
      date={recording.title && <span className="inline-block first-letter:uppercase">{from}</span>}
    >
      <Menu>
        <MenuTrigger render={<Button variant="bare" aria-label={`More for ${title}`} />}>
          <DotsThreeIcon aria-hidden size={18} weight="bold" />
        </MenuTrigger>
        <MenuContent align="end" className={menu}>
          <MenuItem className={item} render={<Link href={href} />}>
            Edit and share
          </MenuItem>
          <MenuItem className={`${item} text-danger`} onSelect={() => setDeleting(true)}>
            Delete
          </MenuItem>
        </MenuContent>
      </Menu>
      <ConfirmDelete recording={recording} open={deleting} onClose={() => setDeleting(false)} />
    </Card>
  );
}

function Still({ recording }: { recording: LocalRecording }) {
  const [still, setStill] = useState<string | null>();
  useEffect(() => {
    let current = true;
    stillOf(recording).then(
      (url) => current && setStill(url),
      () => current && setStill(null),
    );
    return () => {
      current = false;
    };
  }, [recording]);
  if (still === null) return "No picture";
  // eslint-disable-next-line @next/next/no-img-element -- made in this browser
  return still ? <img src={still} alt="" className="absolute inset-0 size-full object-cover" /> : null;
}
