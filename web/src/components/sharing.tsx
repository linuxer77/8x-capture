"use client";

import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@ui-sdk/react/popover";
import { CaretDownIcon } from "@phosphor-icons/react/ssr";
import type { ReactNode } from "react";
import { AllowComments } from "@/components/allow-comments";
import { AllowDownloads } from "@/components/allow-downloads";
import { Button } from "@/components/button";
import { Expiry } from "@/components/expiry";
import { OwnVisibility } from "@/components/own-visibility";
import { VisibilityIcon } from "@/components/visibility-choice";
import type { OwnVideo } from "@/lib/api";

type SharingProps = {
  video: OwnVideo;
  /** Missing until it's known. */
  commentsOn?: boolean;
  onChanged: () => void;
  onComments: () => Promise<void>;
};

/** Everything the owner can decide about a link, behind one button. */
export function Sharing({ video, commentsOn, onChanged, onComments }: SharingProps) {
  return (
    <Popover>
      <PopoverTrigger render={<Button />}>
        <VisibilityIcon value={video.visibility} />
        Sharing
        <CaretDownIcon aria-hidden size={16} className="text-text-2" />
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="popup z-20 w-[min(21rem,calc(100vw-2rem))] rounded-panel bg-surface p-5 shadow-[0_16px_48px_rgb(0_0_0/0.6)] ring-1 ring-line-strong outline-none"
      >
        <PopoverTitle className="text-title-3">Sharing</PopoverTitle>
        <Setting label="Who can watch">
          <OwnVisibility video={video} onChanged={onChanged} />
        </Setting>
        <Setting label="When it expires">
          <Expiry video={video} onChanged={onChanged} />
        </Setting>
        <div className="mt-4 border-t border-line pt-3">
          <AllowDownloads video={video} onChanged={onChanged} />
          {commentsOn !== undefined && <AllowComments videoId={video.id} on={commentsOn} onChanged={onComments} />}
        </div>
      </PopoverContent>
    </Popover>
  );
}

/** The choice inside already carries this name for screen readers. */
function Setting({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="mt-4 [&_[role=combobox]]:w-full">
      <p aria-hidden className="mb-2 text-small text-text-2">
        {label}
      </p>
      {children}
    </div>
  );
}
