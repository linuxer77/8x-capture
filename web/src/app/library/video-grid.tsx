"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CopyLink } from "@/components/copy-link";
import { LocalTime, useLocal } from "@/components/local-time";
import { VideoActions } from "@/components/video-actions";
import { VisibilityIcon, visibilityLabels } from "@/components/visibility-choice";
import type { OwnVideo } from "@/lib/api";
import { clock, until } from "@/lib/format";

type VideoGridProps = {
  videos: OwnVideo[];
  /** Recordings in this browser, by the video that was made from them. */
  originals: Map<string, string>;
};

export function VideoGrid({ videos, originals }: VideoGridProps) {
  const router = useRouter();
  return (
    <ul className="grid gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
      {videos.map((video) => {
        const original = originals.get(video.id);
        return (
          <li key={video.id} className="min-w-0">
            <Link href={`/v/${video.share_id}`} className="group block rounded-panel">
              <div className="relative grid aspect-video place-items-center overflow-hidden rounded-panel bg-surface ring-1 ring-line group-hover:ring-line-strong">
                {video.has_poster ? (
                  <Image
                    src={`/api/v1/share/${video.share_id}/poster`}
                    alt=""
                    fill
                    unoptimized
                    className="object-cover"
                  />
                ) : (
                  <span className="text-small text-text-2">
                    {video.status === "uploading" ? "Uploading" : video.status === "failed" ? "Didn’t finish" : ""}
                  </span>
                )}
                <span className="absolute right-2 bottom-2 rounded-small bg-black/75 px-1.5 py-0.5 font-mono text-small">
                  {clock(video.duration_ms)}
                </span>
              </div>
              <span title={video.title} className="mt-3 line-clamp-2 font-medium wrap-anywhere underline-offset-4 group-hover:underline">
                {video.title}
              </span>
            </Link>
            <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-small font-normal text-text-2">
              <span className="flex items-center gap-1.5">
                <VisibilityIcon value={video.visibility} />
                {visibilityLabels[video.visibility]}
              </span>
              <LocalTime at={video.created_at} />
              {video.expires_at && <Expires at={video.expires_at} />}
            </p>
            <div className="mt-3 flex items-center gap-2">
              {video.status === "uploading" && original ? (
                <Link href={`/edit/${original}`} className="text-link mr-auto">
                  Continue upload
                </Link>
              ) : (
                original && (
                  <Link href={`/edit/${original}`} className="text-link mr-auto text-text-2">
                    Original
                  </Link>
                )
              )}
              <span className="ml-auto flex gap-2">
                {video.status !== "failed" && <CopyLink shareId={video.share_id} />}
                <VideoActions video={video} onRenamed={() => router.refresh()} onDeleted={() => router.refresh()} />
              </span>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function Expires({ at }: { at: string }) {
  return <span>{useLocal(() => `Expires ${until(Date.parse(at))}`)}</span>;
}
