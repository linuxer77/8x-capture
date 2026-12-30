"use client";

import { useState } from "react";
import { VisibilityChoice } from "@/components/visibility-choice";
import { api, type OwnVideo, type Visibility } from "@/lib/api";

type OwnVisibilityProps = { video: OwnVideo; onChanged: (video: OwnVideo) => void };

/** Shows the new choice at once, and goes back if the server didn't accept it. */
export function OwnVisibility({ video, onChanged }: OwnVisibilityProps) {
  const [wanted, setWanted] = useState<Visibility>();
  const [failed, setFailed] = useState(false);

  async function change(visibility: Visibility) {
    setWanted(visibility);
    setFailed(false);
    const { data } = await api
      .PATCH("/v1/videos/{id}", { params: { path: { id: video.id } }, body: { visibility } })
      .catch(() => ({ data: undefined }));
    setWanted(undefined);
    if (data) onChanged(data);
    else setFailed(true);
  }

  return (
    <div>
      <VisibilityChoice
        value={wanted ?? video.visibility}
        onChange={(value) => void change(value)}
        disabled={!!wanted}
      />
      {failed && (
        <p role="alert" className="mt-2 text-small text-danger">
          That wasn’t saved. Try again.
        </p>
      )}
    </div>
  );
}
