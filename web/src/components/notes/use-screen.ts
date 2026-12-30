import { useEffect, useState } from "react";
import { api, type ScreenLine } from "@/lib/api";

const NONE: ScreenLine[] = [];

/** The text on screen in a video. `version` changes when it was read again. */
export function useScreen(shareId: string, version: string | undefined) {
  const [read, setRead] = useState<{ version: string; lines: ScreenLine[] }>();

  useEffect(() => {
    if (!version) return;
    let gone = false;
    void api
      .GET("/v1/share/{share_id}/screen", { params: { path: { share_id: shareId } } })
      .then(({ data }) => !gone && data && setRead({ version, lines: data }))
      .catch(() => {});
    return () => {
      gone = true;
    };
  }, [shareId, version]);

  return version && read?.version === version ? read.lines : NONE;
}
