"use client";

import { useState } from "react";
import { Toggle } from "@/components/toggle";
import { api, type OwnVideo } from "@/lib/api";

type AllowDownloadsProps = { video: OwnVideo; onChanged: (video: OwnVideo) => void };

/** Whether people with the link can save the video. It shows the new choice at once. */
export function AllowDownloads({ video, onChanged }: AllowDownloadsProps) {
  const [wanted, setWanted] = useState<boolean>();
  const [failed, setFailed] = useState(false);

  async function change(downloads_on: boolean) {
    setWanted(downloads_on);
    const { data } = await api
      .PATCH("/v1/videos/{id}", { params: { path: { id: video.id } }, body: { downloads_on } })
      .catch(() => ({ data: undefined }));
    setFailed(!data);
    if (data) onChanged(data);
    else setWanted(undefined);
  }

  return (
    <div className="max-sm:order-last">
      <label className="flex min-h-10 cursor-pointer items-center gap-3 pointer-coarse:min-h-11">
        <Toggle checked={wanted ?? video.downloads_on} onChange={(on) => void change(on)} />
        Let viewers download it
      </label>
      {failed && (
        <p role="alert" className="text-small text-danger">
          That wasn’t saved. Try again.
        </p>
      )}
    </div>
  );
}
