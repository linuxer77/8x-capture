"use client";

import { Menu, MenuContent, MenuItem, MenuTrigger } from "@ui-sdk/react/menu";
import { Ellipsis, Laptop, Pencil } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/button";
import { ConfirmDelete } from "@/components/delete-recording";
import { LinkButton } from "@/components/link-button";
import { item, menu } from "@/components/menu";
import { fileSize, when } from "@/lib/format";
import { stillOf } from "@/lib/recorder/still";
import type { LocalRecording } from "@/lib/recorder/store";
import { Card, grid } from "./card";

export function LocalGrid({ recordings }: { recordings: LocalRecording[] }) {
  return (
    <ul className={grid}>
      {recordings.map((recording) => (
        <LocalCard key={recording.id} recording={recording} />
      ))}
    </ul>
  );
}

function LocalCard({ recording }: { recording: LocalRecording }) {
  const [deleting, setDeleting] = useState(false);
  const from = when(recording.startedAt);
  const title = recording.title ?? `Recording from ${from}`;
  const href = `/edit/${recording.id}`;
  return (
    <Card
      href={href}
      title={title}
      durationMs={recording.durationMs}
      picture={<Still recording={recording} />}
      details={
        <>
          <span className="flex items-center gap-1.5">
            <Laptop aria-hidden size={16} strokeWidth={1.5} className="shrink-0" />
            {recording.shared?.ready ? "Original of a shared video" : "Not shared"}
          </span>
          {recording.title && <span className="inline-block first-letter:uppercase">{from}</span>}
          <span>{fileSize(recording.size)}</span>
        </>
      }
    >
      <LinkButton href={href} aria-label={`Edit ${title}`}>
        <Pencil aria-hidden size={16} strokeWidth={1.5} />
        Edit
      </LinkButton>
      <Menu>
        <MenuTrigger render={<Button variant="icon" aria-label={`More for ${title}`} />}>
          <Ellipsis aria-hidden size={20} strokeWidth={1.5} />
        </MenuTrigger>
        <MenuContent className={menu}>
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
