"use client";

import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@ui-sdk/react/alert-dialog";
import { useState } from "react";
import { Button } from "@/components/button";
import { clock, when } from "@/lib/format";
import { deleteRecording, type LocalRecording } from "@/lib/recorder/store";

type DeleteRecordingProps = { recording: LocalRecording; onDeleted?: () => void };

export function DeleteRecording({ recording, onDeleted }: DeleteRecordingProps) {
  const [failed, setFailed] = useState(false);
  const length = recording.durationMs ? `${clock(recording.durationMs)} long, from` : "From";

  async function remove() {
    setFailed(false);
    try {
      await deleteRecording(recording.id);
      onDeleted?.();
    } catch {
      setFailed(true);
    }
  }

  return (
    <>
      <AlertDialog>
        <AlertDialogTrigger render={<Button variant="danger" />}>
          {recording.shared?.ready ? "Delete original" : "Delete"}
        </AlertDialogTrigger>
        <AlertDialogBackdrop className="fixed inset-0 z-20 bg-black/70 transition-opacity duration-(--dur-base) data-ending-style:opacity-0 data-starting-style:opacity-0" />
        <AlertDialogContent className="popup fixed top-1/2 left-1/2 z-30 w-[min(440px,calc(100vw-32px))] -translate-1/2 rounded-panel bg-surface p-6 shadow-[0_16px_48px_rgb(0_0_0/0.6)] ring-1 ring-line-strong outline-none">
          <AlertDialogTitle className="text-title-3">{recording.shared?.ready ? "Delete the original?" : "Delete this recording?"}</AlertDialogTitle>
          <AlertDialogDescription className="mt-2 text-text-2">
            {length} {when(recording.startedAt)}.{" "}
            {recording.shared?.ready
              ? "This removes the original from this computer. The shared video stays."
              : "This removes it from this browser, and it can’t be undone."}
          </AlertDialogDescription>
          <div className="mt-6 flex justify-end gap-3">
            <AlertDialogClose render={<Button />}>Keep it</AlertDialogClose>
            <AlertDialogClose render={<Button variant="danger" />} onClick={() => void remove()}>
              Delete
            </AlertDialogClose>
          </div>
        </AlertDialogContent>
      </AlertDialog>
      {failed && (
        <p role="alert" className="text-small text-danger">
          It couldn’t be deleted. Try again.
        </p>
      )}
    </>
  );
}
