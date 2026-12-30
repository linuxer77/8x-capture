"use client";

import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@ui-sdk/react/alert-dialog";
import { useState } from "react";
import { Button } from "@/components/button";
import { backdrop, panel } from "@/components/panel";
import { clock, when } from "@/lib/format";
import { deleteRecording, type LocalRecording } from "@/lib/recorder/store";

type DeleteRecordingProps = { recording: LocalRecording; onDeleted?: () => void };

/** A button that asks first. */
export function DeleteRecording(props: DeleteRecordingProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="danger" onClick={() => setOpen(true)}>
        {props.recording.shared?.ready ? "Delete original" : "Delete"}
      </Button>
      <ConfirmDelete {...props} open={open} onClose={() => setOpen(false)} />
    </>
  );
}

type ConfirmDeleteProps = DeleteRecordingProps & { open: boolean; onClose: () => void };

export function ConfirmDelete({ recording, onDeleted, open, onClose }: ConfirmDeleteProps) {
  const [failed, setFailed] = useState(false);
  const length = recording.durationMs ? `${clock(recording.durationMs)} long, from` : "From";
  const shared = recording.shared?.ready;

  function close() {
    setFailed(false);
    onClose();
  }

  async function remove() {
    setFailed(false);
    try {
      await deleteRecording(recording.id);
      close();
      onDeleted?.();
    } catch {
      setFailed(true);
    }
  }

  return (
    <AlertDialog open={open} onOpenChange={(next) => !next && close()}>
      <AlertDialogBackdrop className={backdrop} />
      <AlertDialogContent className={panel}>
        <AlertDialogTitle className="text-title-3">
          {shared ? "Delete the original?" : "Delete this recording?"}
        </AlertDialogTitle>
        <AlertDialogDescription className="mt-2 text-text-2">
          {length} {when(recording.startedAt)}.{" "}
          {shared
            ? "This removes the original from this computer. The shared video stays."
            : "This removes it from this browser, and it can’t be undone."}
        </AlertDialogDescription>
        {failed && (
          <p role="alert" className="mt-3 text-danger">
            It couldn’t be deleted. Try again.
          </p>
        )}
        <div className="mt-6 flex justify-end gap-3">
          <AlertDialogClose render={<Button />}>Keep it</AlertDialogClose>
          <Button variant="danger" onClick={() => void remove()}>
            Delete
          </Button>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}
