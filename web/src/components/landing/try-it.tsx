"use client";

import { DownloadSimpleIcon } from "@phosphor-icons/react/ssr";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/button";
import type { LocalRecording } from "@/lib/recorder/store";

/** Ten seconds of the invented app, with its key already hidden. */
const SAMPLE: LocalRecording = {
  ...{ id: "sample", sample: "/demo/try.mp4", startedAt: 0, state: "ready", durationMs: 10_033, size: 266_346 },
  ...{ hasMic: false, hasCamera: false, cameraDelayMs: 0, codec: "h264" },
  edits: {
    masks: [{ id: "key", kind: "box", x: 0.688, y: 0.038, width: 0.151, height: 0.068, start: 0, end: 10.033 }],
  },
};

type Parts = {
  Editor: typeof import("@/components/editor/editor").Editor;
  sharing: typeof import("@/lib/share/session");
};

/** The app's own editor, on a sample. It only arrives once someone scrolls near it. */
export function TryIt() {
  const place = useRef<HTMLDivElement>(null);
  const [parts, setParts] = useState<Parts>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const watcher = new IntersectionObserver(
      ([{ isIntersecting }]) => {
        if (!isIntersecting) return;
        watcher.disconnect();
        Promise.all([import("@/components/editor/editor"), import("@/lib/share/session")]).then(
          ([{ Editor }, sharing]) => setParts({ Editor, sharing }),
          () => setFailed(true),
        );
      },
      { rootMargin: "800px" },
    );
    watcher.observe(place.current!);
    return () => watcher.disconnect();
  }, []);

  return (
    <div ref={place} className="prism-rim rounded-video bg-canvas p-4 sm:p-6 lg:min-h-[44rem]">
      {parts && (
        <parts.Editor
          recording={SAMPLE}
          screen={SAMPLE.sample!}
          finish={(edits) => <Save sharing={parts.sharing} recording={{ ...SAMPLE, edits }} />}
        />
      )}
      {failed && (
        <p role="alert" className="text-danger">
          The editor couldn’t be loaded. Reload the page to try again.
        </p>
      )}
    </div>
  );
}

function Save({ sharing, recording }: { sharing: Parts["sharing"]; recording: LocalRecording }) {
  const state = sharing.useSharing(recording.id);
  const making = state?.phase === "preparing";
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <Button aria-disabled={making} onClick={() => !making && void sharing.saveFile(recording.id, "My edit", recording)}>
        <DownloadSimpleIcon aria-hidden size={16} />
        {making ? `Making it, ${Math.floor(state.share * 100)}%` : "Download your version"}
      </Button>
      <p role="status" className="text-small font-normal text-text-2">
        {state && !making
          ? "That didn’t work in this browser. Try again, or use Chrome."
          : "Made in your browser. Nothing is uploaded."}
      </p>
    </div>
  );
}
