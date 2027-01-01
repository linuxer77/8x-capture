"use client";

import { type Ref, useEffect, useMemo, useState } from "react";
import { Player, type PlayerHandle } from "@/components/player";
import { useScreen } from "@/components/notes/use-screen";
import { api, type Notes, type SharedVideo } from "@/lib/api";
import { toCaptions } from "@/lib/notes/text";

type IssueVideoProps = {
  ref: Ref<PlayerHandle>;
  shareId: string;
  /** When the page already has it. */
  video?: SharedVideo;
  notes?: Notes;
  onTime: (seconds: number) => void;
};

async function getVideo(shareId: string) {
  const { data } = await api
    .GET("/v1/share/{share_id}", { params: { path: { share_id: shareId } } })
    .catch(() => ({ data: undefined }));
  return data;
}

/** The video of the problem, or of the fix. */
export function IssueVideo({ ref, shareId, video: known, notes, onTime }: IssueVideoProps) {
  const [loaded, setLoaded] = useState<SharedVideo | "failed">();
  const video = known ?? loaded;
  const lines = notes?.lines;
  const captions = useMemo(() => (lines?.length ? toCaptions(lines) : undefined), [lines]);
  const screen = useScreen(shareId, notes?.screen_lines ? String(notes.screen_lines) : undefined);

  useEffect(() => {
    if (!known) void getVideo(shareId).then((data) => setLoaded(data ?? "failed"));
  }, [known, shareId]);

  if (!video || video === "failed" || !video.url) {
    return (
      <div role="status" className="grid aspect-video place-items-center rounded-video bg-surface p-6 text-center text-text-2 ring-1 ring-line">
        {video ? "This video can’t be played right now. Reload the page to try again." : "Loading the video…"}
      </div>
    );
  }
  return (
    <Player
      ref={ref}
      bookmarks={video.bookmarks}
      captions={captions}
      screen={screen}
      onTime={onTime}
      src={video.url}
      savable={video.downloads_on || !!video.own}
      refresh={async () => (await getVideo(shareId))?.url ?? undefined}
      poster={video.has_poster ? `/api/v1/share/${shareId}/poster` : undefined}
      durationMs={video.duration_ms}
      ratio={video.width / video.height}
      failure="This video can’t be played right now. Your connection may have dropped. Reload the page to try again."
    />
  );
}
