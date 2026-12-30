"use client";

import { MenuItem } from "@ui-sdk/react/menu";
import { UsersRound } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/button";
import { CopyLink } from "@/components/copy-link";
import { LinkButton } from "@/components/link-button";
import { LocalTime, useLocal } from "@/components/local-time";
import { ManageAccess } from "@/components/manage-access";
import { item } from "@/components/menu";
import { VideoActions } from "@/components/video-actions";
import { VisibilityIcon, visibilityLabels } from "@/components/visibility-choice";
import type { OwnVideo } from "@/lib/api";
import { until } from "@/lib/format";
import { Card, grid } from "./card";

type VideoGridProps = {
  videos: OwnVideo[];
  /** Recordings in this browser, by the video that was made from them. */
  originals: Map<string, string>;
};

const unready = { uploading: "Upload not finished", failed: "Didn’t finish", ready: "" };

export function VideoGrid({ videos, originals }: VideoGridProps) {
  return (
    <ul className={grid}>
      {videos.map((video) => (
        <VideoCard key={video.id} video={video} original={originals.get(video.id)} />
      ))}
    </ul>
  );
}

function VideoCard({ video, original }: { video: OwnVideo; original?: string }) {
  const router = useRouter();
  const [managing, setManaging] = useState(false);
  const [said, setSaid] = useState<string>();
  const ready = video.status === "ready";
  const hidden = video.visibility === "private";

  useEffect(() => {
    if (!said) return;
    const timer = setTimeout(() => setSaid(undefined), 4000);
    return () => clearTimeout(timer);
  }, [said]);

  function manage() {
    setSaid(undefined);
    setManaging(true);
  }

  async function copyPrivate() {
    try {
      await navigator.clipboard.writeText(`${location.origin}/v/${video.share_id}`);
      setSaid("Link copied. Only you can open it.");
    } catch {
      setSaid("The link couldn’t be copied.");
    }
  }

  return (
    <Card
      href={`/v/${video.share_id}`}
      title={video.title}
      durationMs={video.duration_ms}
      picture={
        video.has_poster ? (
          <Image src={`/api/v1/share/${video.share_id}/poster`} alt="" fill unoptimized className="object-cover" />
        ) : (
          unready[video.status]
        )
      }
      details={
        <>
          <span className="flex items-center gap-1.5">
            <VisibilityIcon value={video.visibility} />
            {video.workspace_id && hidden ? "You and its workspace" : visibilityLabels[video.visibility]}
          </span>
          {video.workspace_id && !hidden && <span>In a workspace</span>}
          <span className="inline-block first-letter:uppercase">
            <LocalTime at={video.created_at} />
          </span>
          {video.expires_at && <Expires at={video.expires_at} />}
        </>
      }
    >
      {video.status === "uploading" && original ? (
        <LinkButton href={`/edit/${original}`}>Continue upload</LinkButton>
      ) : ready && hidden ? (
        <Button onClick={manage}>
          <UsersRound aria-hidden size={16} strokeWidth={1.5} />
          Manage access
        </Button>
      ) : (
        ready && <CopyLink shareId={video.share_id} />
      )}
      <VideoActions video={video} onRenamed={() => router.refresh()} onDeleted={() => router.refresh()}>
        {ready && hidden && (
          <MenuItem className={item} onSelect={() => void copyPrivate()}>
            Copy private link
          </MenuItem>
        )}
        {ready && !hidden && (
          <MenuItem className={item} onSelect={manage}>
            Manage access
          </MenuItem>
        )}
        {original && (
          <MenuItem className={item} render={<Link href={`/edit/${original}`} />}>
            Open original
          </MenuItem>
        )}
      </VideoActions>
      <span role="status" className="min-w-0 text-small font-normal text-text-2">
        {said}
      </span>
      <ManageAccess video={video} open={managing} onClose={() => setManaging(false)} />
    </Card>
  );
}

function Expires({ at }: { at: string }) {
  return <span>{useLocal(() => `Expires ${until(Date.parse(at))}`)}</span>;
}
