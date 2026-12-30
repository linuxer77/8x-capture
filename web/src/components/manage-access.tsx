"use client";

import { Dialog, DialogBackdrop, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@ui-sdk/react/dialog";
import { useRouter } from "next/navigation";
import { type ReactNode, useState } from "react";
import { AllowDownloads } from "@/components/allow-downloads";
import { Button } from "@/components/button";
import { CopyLink } from "@/components/copy-link";
import { Expiry } from "@/components/expiry";
import { OwnVisibility } from "@/components/own-visibility";
import { backdrop, panel } from "@/components/panel";
import type { OwnVideo } from "@/lib/api";

type ManageAccessProps = { video: OwnVideo; open: boolean; onClose: () => void };

/** Everything about who can open a video, without leaving the list. Each change is saved at once. */
export function ManageAccess({ video, open, onClose }: ManageAccessProps) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogBackdrop className={backdrop} />
      <DialogContent className={panel}>
        <DialogTitle className="text-title-3">Manage access</DialogTitle>
        <DialogDescription className="mt-1 line-clamp-2 wrap-anywhere text-text-2">{video.title}</DialogDescription>
        <Settings video={video} />
      </DialogContent>
    </Dialog>
  );
}

function Settings({ video }: { video: OwnVideo }) {
  const router = useRouter();
  const [shown, setShown] = useState(video);
  const change = (next: OwnVideo) => {
    setShown(next);
    router.refresh();
  };
  return (
    <>
      <div className="mt-5 divide-y divide-line border-y border-line">
        <Row label="Who can watch">
          <OwnVisibility video={shown} onChanged={change} />
        </Row>
        <Row label="When it expires">
          <Expiry video={shown} onChanged={change} />
        </Row>
        <div className="py-2">
          <AllowDownloads video={shown} onChanged={change} />
        </div>
      </div>
      <div className="mt-6 flex justify-end gap-3">
        <CopyLink shareId={shown.share_id} />
        <DialogClose render={<Button />}>Done</DialogClose>
      </div>
    </>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
      <span aria-hidden className="text-text-2">
        {label}
      </span>
      {children}
    </div>
  );
}
