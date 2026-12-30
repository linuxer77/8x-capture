"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { CopyLink } from "@/components/copy-link";
import { LocalTime } from "@/components/local-time";
import { OwnVisibility } from "@/components/own-visibility";
import { Player } from "@/components/player";
import { VideoActions } from "@/components/video-actions";
import { api, type OwnVideo, type SharedVideo } from "@/lib/api";

type SharedViewProps = { shareId: string; video: SharedVideo; startAt: number };

export function SharedView({ shareId, video, startAt }: SharedViewProps) {
  const router = useRouter();
  const { own, status, url } = video;
  const waiting = status === "uploading";

  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => router.refresh(), 5000);
    return () => clearInterval(timer);
  }, [waiting, router]);

  async function refresh() {
    const { data } = await api.GET("/v1/share/{share_id}", { params: { path: { share_id: shareId } } });
    return data?.url ?? undefined;
  }

  // As large as fits with the title still in view.
  const width = `max(480px, calc((100dvh - 230px) * ${video.width / video.height}))`;
  return (
    <div className="mx-auto" style={{ maxWidth: width }}>
      {url ? (
        <Player
          src={url}
          refresh={refresh}
          poster={video.has_poster ? `/api/v1/share/${shareId}/poster` : undefined}
          durationMs={video.duration_ms}
          ratio={video.width / video.height}
          startAt={startAt}
          failure="This video can’t be played right now. The owner may have made it private, or your connection may have dropped. Reload the page to try again."
        />
      ) : (
        <div
          role="status"
          className="grid aspect-video w-full place-items-center rounded-video bg-surface p-6 text-center ring-1 ring-line"
        >
          <div>
            <p className="text-title-3">
              {waiting ? "This video is still uploading" : "This video didn’t finish uploading"}
            </p>
            <p className="mt-2 text-text-2">
              {waiting
                ? "It’ll start showing here as soon as it’s ready."
                : "Share the recording again from the computer it was made on."}
            </p>
          </div>
        </div>
      )}
      <div className="mt-5 flex flex-wrap items-start justify-between gap-x-8 gap-y-4">
        <div className="min-w-0 flex-1 basis-72">
          <h1 className="text-title-2 wrap-anywhere">{video.title}</h1>
          <p className="mt-1 text-text-2">
            {video.owner_name}, <LocalTime at={video.created_at} />
          </p>
        </div>
        {own && <OwnerControls video={own} />}
      </div>
    </div>
  );
}

function OwnerControls({ video }: { video: OwnVideo }) {
  const router = useRouter();
  return (
    <div className="flex flex-wrap items-center gap-3">
      <OwnVisibility video={video} onChanged={() => router.refresh()} />
      <CopyLink shareId={video.share_id} />
      <VideoActions
        video={video}
        onRenamed={() => router.refresh()}
        onDeleted={() => router.push("/library")}
      />
    </div>
  );
}
