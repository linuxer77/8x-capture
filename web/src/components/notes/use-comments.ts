import { useCallback, useEffect, useState } from "react";
import { api, type Comments } from "@/lib/api";

async function getComments(shareId: string) {
  const { data } = await api
    .GET("/v1/share/{share_id}/comments", { params: { path: { share_id: shareId } } })
    .catch(() => ({ data: undefined }));
  return data;
}

/** What people said, looked up again every few seconds while the page is in view. */
export function useComments(shareId: string) {
  const [comments, setComments] = useState<Comments>();
  const [failed, setFailed] = useState(false);
  const load = useCallback(
    () =>
      getComments(shareId).then((next) => {
        setFailed(!next);
        if (next) setComments(next);
      }),
    [shareId],
  );

  useEffect(() => {
    void load();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, 5000);
    return () => clearInterval(timer);
  }, [load]);

  return { comments, failed, load };
}
