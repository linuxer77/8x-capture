"use client";

import { MenuItem } from "@ui-sdk/react/menu";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { CopyLink } from "@/components/copy-link";
import { LocalTime, useLocal } from "@/components/local-time";
import { ManageAccess } from "@/components/manage-access";
import { item } from "@/components/menu";
import { Poster } from "@/components/poster";
import { VideoActions } from "@/components/video-actions";
import { VisibilityIcon, visibilityLabels } from "@/components/visibility-choice";
import type { OwnVideo } from "@/lib/api";
import { until } from "@/lib/format";
import { Card, type View } from "./card";

const unready = { uploading: "Upload not finished", failed: "Didn’t finish", ready: "" };

type VideoCardProps = {
  video: OwnVideo;
  /** The recording in this browser that it was made from. */
  original?: string;
  view: View;
};

/** An uploaded video. */
export function VideoCard({ video, original, view }: VideoCardProps) {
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
      view={view}
      href={`/v/${video.share_id}`}
      title={video.title}
      durationMs={video.duration_ms}
      picture={
        video.has_poster ? (
          <Poster shareId={video.share_id} />
        ) : (
          unready[video.status]
        )
      }
      details={
        said ? (
          <span role="status">{said}</span>
        ) : (
          <>
            <span className="flex items-center gap-1.5">
              <VisibilityIcon value={video.visibility} />
              {video.in_issue && hidden
                ? "You and its project"
                : video.workspace_id && hidden
                  ? "You and its organization"
                  : visibilityLabels[video.visibility]}
            </span>
            {video.workspace_id && !hidden && <span>In an organization</span>}
            {video.expires_at && <Expires at={video.expires_at} />}
            {video.status === "uploading" && original && (
              <Link href={`/edit/${original}`} className="text-link text-text">
                Continue upload
              </Link>
            )}
          </>
        )
      }
      date={
        !said && (
          <span className="inline-block first-letter:uppercase">
            <LocalTime at={video.created_at} />
          </span>
        )
      }
    >
      {ready && !hidden && <CopyLink small shareId={video.share_id} />}
      <VideoActions bare video={video} onRenamed={() => router.refresh()} onDeleted={() => router.refresh()}>
        {ready && hidden && (
          <MenuItem className={item} onSelect={() => void copyPrivate()}>
            Copy private link
          </MenuItem>
        )}
        {ready && (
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
      <ManageAccess video={video} open={managing} onClose={() => setManaging(false)} />
    </Card>
  );
}

function Expires({ at }: { at: string }) {
  return <span>{useLocal(() => `Expires ${until(Date.parse(at))}`)}</span>;
}
