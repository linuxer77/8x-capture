"use client";

import { useState } from "react";
import { Toggle } from "@/components/toggle";
import { api } from "@/lib/api";

type AllowCommentsProps = { videoId: string; on: boolean; onChanged: () => Promise<void> };

export function AllowComments({ videoId, on, onChanged }: AllowCommentsProps) {
  const [wanted, setWanted] = useState<boolean>();
  const [failed, setFailed] = useState(false);

  async function change(comments_on: boolean) {
    setWanted(comments_on);
    const { data } = await api
      .PATCH("/v1/videos/{id}", { params: { path: { id: videoId } }, body: { comments_on } })
      .catch(() => ({ data: undefined }));
    setFailed(!data);
    await onChanged();
    setWanted(undefined);
  }

  return (
    <div>
      <label className="flex min-h-10 cursor-pointer items-center gap-3 pointer-coarse:min-h-11">
        <Toggle checked={wanted ?? on} onChange={(next) => void change(next)} />
        Allow comments
      </label>
      {failed && (
        <p role="alert" className="text-small text-danger">
          That wasn’t saved. Try again.
        </p>
      )}
    </div>
  );
}
