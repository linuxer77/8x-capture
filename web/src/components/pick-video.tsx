"use client";

import { Dialog, DialogBackdrop, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@ui-sdk/react/dialog";
import { useEffect, useState } from "react";
import { Button } from "@/components/button";
import { LocalTime } from "@/components/local-time";
import { backdrop, panel } from "@/components/panel";
import { Poster } from "@/components/poster";
import { api, NO_CONNECTION, type OwnVideo } from "@/lib/api";
import { clock } from "@/lib/format";

type PickVideoProps = {
  open: boolean;
  onClose: () => void;
  /** Returns what went wrong, if anything did. */
  onPick: (videoId: string) => Promise<string | undefined>;
};

/** One of your own uploaded videos, for an issue. */
export function PickVideo({ open, onClose, onPick }: PickVideoProps) {
  const [busy, setBusy] = useState(false);
  return (
    <Dialog open={open} onOpenChange={(next) => !next && !busy && onClose()}>
      <DialogBackdrop className={backdrop} />
      <DialogContent className={panel}>
        <DialogTitle className="text-title-3">Choose a video</DialogTitle>
        <DialogDescription className="mt-2 text-text-2">
          Everyone in the project can watch it, even when it’s private or has a password.
        </DialogDescription>
        {open && <Videos busy={busy} onBusy={setBusy} onPick={onPick} />}
        <div className="mt-6 flex justify-end">
          <DialogClose render={<Button />}>Cancel</DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  );
}

type VideosProps = Pick<PickVideoProps, "onPick"> & { busy: boolean; onBusy: (busy: boolean) => void };

function Videos({ busy, onBusy, onPick }: VideosProps) {
  const [videos, setVideos] = useState<OwnVideo[]>();
  const [problem, setProblem] = useState<string>();

  useEffect(() => {
    void api
      .GET("/v1/videos")
      .then(({ data, error }) => {
        if (data) setVideos(data.videos.filter(({ status }) => status === "ready"));
        else setProblem(error.message);
      })
      .catch(() => setProblem(NO_CONNECTION));
  }, []);

  async function pick(id: string) {
    if (busy) return;
    onBusy(true);
    setProblem(await onPick(id).catch(() => NO_CONNECTION));
    onBusy(false);
  }

  return (
    <>
      {!videos && !problem && (
        <p role="status" className="mt-5 text-text-2">
          Loading your videos…
        </p>
      )}
      {videos?.length === 0 && <p className="mt-5">You haven’t uploaded a video yet.</p>}
      {!!videos?.length && (
        <ul className="-mx-2 mt-4 max-h-[min(22rem,50dvh)] overflow-y-auto overscroll-contain">
          {videos.map((video) => (
            <li key={video.id}>
              <button
                type="button"
                aria-disabled={busy}
                onClick={() => void pick(video.id)}
                className="press flex w-full items-center gap-4 rounded-control p-2 text-left -outline-offset-2 hover:bg-raised"
              >
                <span className="relative grid aspect-video w-24 shrink-0 overflow-hidden rounded-small bg-black ring-1 ring-line-strong">
                  {video.has_poster && (
                    <Poster shareId={video.share_id} />
                  )}
                </span>
                <span className="min-w-0">
                  <span className="line-clamp-2 font-medium wrap-anywhere">{video.title}</span>
                  <span className="mt-0.5 block text-small font-normal text-text-2">
                    {clock(video.duration_ms)}, <LocalTime at={video.created_at} />
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {problem && (
        <p role="alert" className="mt-4 text-danger">
          {problem}
        </p>
      )}
    </>
  );
}
