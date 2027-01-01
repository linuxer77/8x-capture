"use client";

import { Progress, ProgressIndicator, ProgressLabel, ProgressTrack, ProgressValue } from "@ui-sdk/react/progress";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/button";
import { DeleteRecording } from "@/components/delete-recording";
import { LoadingMark } from "@/components/loading-mark";
import {
  EmptyRecording,
  finishRecording,
  canKeepFiles,
  getFile,
  getPieces,
  getRecording,
  recordingsInUse,
  type LocalRecording,
  onRecordingsChange,
} from "@/lib/recorder/store";
import { defaultTitle } from "@/lib/format";
import { Editor } from "@/components/editor/editor";
import { ShareRecording } from "./share-recording";

type View =
  | { kind: "loading" }
  | { kind: "preparing"; share: number }
  | { kind: "ready"; recording: LocalRecording; screen: string; camera?: string; recovered: boolean }
  | { kind: "missing" | "busy" }
  | { kind: "empty"; recording: LocalRecording }
  | { kind: "failed"; recording: LocalRecording; why?: "space" | "private" };

export function LocalVideo({ id }: { id: string }) {
  const router = useRouter();
  const [view, setView] = useState<View>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    const urls: string[] = [];
    const show = (next: View) => current && setView(next);
    const link = async (recording: LocalRecording, track: "screen" | "camera") => {
      const url = URL.createObjectURL(await getFile(recording, track));
      urls.push(url);
      return url;
    };

    async function load() {
      const found = await getRecording(id);
      if (!found) return show({ kind: "missing" });
      if (found.state === "recording" && (await recordingsInUse()).has(id)) return show({ kind: "busy" });
      try {
        if (found.state !== "ready") show({ kind: "preparing", share: 0 });
        const recording = await finishRecording(id, (share) => show({ kind: "preparing", share }));
        if (!recording) return show({ kind: "missing" });
        const screen = await link(recording, "screen");
        const camera = recording.hasCamera ? await link(recording, "camera") : undefined;
        if (!current) return urls.forEach((url) => URL.revokeObjectURL(url));
        show({ kind: "ready", recording, screen, camera, recovered: found.state === "recording" });
      } catch (error) {
        if (error instanceof EmptyRecording) return show({ kind: "empty", recording: found });
        console.error("The recording couldn't be prepared:", error);
        const full = error instanceof DOMException && error.name === "QuotaExceededError";
        const why = full ? "space" : (await canKeepFiles()) ? undefined : "private";
        show({ kind: "failed", recording: found, why });
      }
    }
    load().catch(() => show({ kind: "missing" }));
    return () => {
      current = false;
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [id, attempt]);

  const ready = view.kind === "ready";
  useEffect(() => {
    if (!ready) return;
    let current = true;
    const stop = onRecordingsChange(async () => {
      const recording = await getRecording(id);
      if (!current || !recording) return;
      setView((view) => (view.kind === "ready" ? { ...view, recording } : view));
    });
    return () => {
      current = false;
      stop();
    };
  }, [id, ready]);

  const leave = () => router.push("/library");

  switch (view.kind) {
    case "loading":
      return <LoadingMark />;
    case "preparing":
      return (
        <Progress value={Math.round(view.share * 100)} className="mx-auto mt-[20dvh] max-w-[27.5rem]">
          <div className="flex justify-between gap-4">
            <ProgressLabel>Preparing your recording…</ProgressLabel>
            <ProgressValue className="font-mono text-small tabular-nums" />
          </div>
          <ProgressTrack className="mt-3 h-1 overflow-hidden rounded-full bg-line-strong">
            <ProgressIndicator className="prism-line h-full rounded-full" />
          </ProgressTrack>
        </Progress>
      );
    case "missing":
      return (
        <Message title="This recording isn’t in this browser">
          <p>Recordings stay in the browser that made them. This one may have been deleted, or made somewhere else.</p>
          <p className="mt-6">
            <Link href="/library" className="text-link text-text">
              See your recordings
            </Link>
          </p>
        </Message>
      );
    case "busy":
      return (
        <Message title="Still recording">
          <p>This is being recorded in another tab. It opens there when you press Stop.</p>
        </Message>
      );
    case "empty":
      return (
        <Message title="There’s nothing to recover">
          <p>This recording was cut off before anything was saved.</p>
          <div className="mt-6">
            <DeleteRecording recording={view.recording} onDeleted={leave} />
          </div>
        </Message>
      );
    case "failed":
      return (
        <Message title="This recording couldn’t be prepared">
          <p>
            {reasons[view.why ?? "unknown"]}
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            {view.why !== "private" && (
              <Button
                variant="primary"
                onClick={() => {
                  setView({ kind: "loading" });
                  setAttempt(attempt + 1);
                }}
              >
                Try again
              </Button>
            )}
            <Button
              variant={view.why === "private" ? "primary" : undefined}
              onClick={() => void saveAsRecorded(view.recording)}
            >
              Save video
            </Button>
            <DeleteRecording recording={view.recording} onDeleted={leave} />
          </div>
        </Message>
      );
    case "ready": {
      const { recording, screen, camera, recovered } = view;
      const note = recovered ? "Recovered. The last second or two before it was cut off may be missing." : endings[recording.endedBy ?? "person"];
      return (
        <>
          <ShareRecording recording={recording} onDeleted={leave} />
          {note && (
            <p role="status" className="mb-5 text-text-2">
              {note}
            </p>
          )}
          <Editor recording={recording} screen={screen} camera={camera} />
        </>
      );
    }
  }
}

const reasons = {
  space: "There isn’t enough free space. The recording is safe. Free up some space, then try again.",
  private:
    "Private windows can’t keep recordings in this browser. Save the video before you close this window, and use a normal window next time.",
  unknown: "The recording is still saved on this computer. Try again.",
};

/** Without any edits, and with the camera as a file of its own. */
async function saveAsRecorded({ id, title, startedAt, hasCamera }: LocalRecording) {
  for (const track of hasCamera ? (["screen", "camera"] as const) : (["screen"] as const)) {
    const url = URL.createObjectURL(await getPieces(id, track));
    const name = `${title ?? defaultTitle(startedAt)}${track === "camera" ? " (camera)" : ""}.webm`;
    Object.assign(document.createElement("a"), { href: url, download: name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }
}

const endings: Record<NonNullable<LocalRecording["endedBy"]>, string | undefined> = {
  person: undefined,
  sharing: undefined,
  limit: "This recording reached the 30-minute limit. Everything up to then is here.",
  space: "This computer ran out of space, so the recording stopped. Everything up to then is here.",
  error: "The browser stopped this recording early. Everything up to then is here.",
};

function Message({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mx-auto mt-[16dvh] max-w-[27.5rem]">
      <h1 className="text-title-2">{title}</h1>
      <div className="mt-3 text-text-2">{children}</div>
    </div>
  );
}
