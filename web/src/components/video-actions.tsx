"use client";

import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@ui-sdk/react/alert-dialog";
import { Dialog, DialogBackdrop, DialogClose, DialogContent, DialogTitle } from "@ui-sdk/react/dialog";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@ui-sdk/react/menu";
import { Ellipsis } from "lucide-react";
import { type FormEvent, useState } from "react";
import { Button } from "@/components/button";
import { TextField } from "@/components/text-field";
import { api, type OwnVideo } from "@/lib/api";
import { listRecordings, updateRecording } from "@/lib/recorder/store";

const backdrop =
  "fixed inset-0 z-20 bg-black/70 transition-opacity duration-(--dur-base) data-ending-style:opacity-0 data-starting-style:opacity-0";
const panel =
  "popup fixed top-1/2 left-1/2 z-30 w-[min(440px,calc(100vw-32px))] -translate-1/2 rounded-panel bg-surface p-6 shadow-[0_16px_48px_rgb(0_0_0/0.6)] ring-1 ring-line-strong outline-none";
const item =
  "flex min-h-9 w-full cursor-default items-center rounded-small px-2 py-1.5 outline-none data-highlighted:bg-line-strong pointer-coarse:min-h-11";

const NO_CONNECTION = "That didn’t reach the server. Check your connection, then try again.";

type VideoActionsProps = {
  video: OwnVideo;
  onRenamed: (video: OwnVideo) => void;
  onDeleted: () => void;
};

export function VideoActions({ video, onRenamed, onDeleted }: VideoActionsProps) {
  const [open, setOpen] = useState<"rename" | "delete">();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();
  const path = { params: { path: { id: video.id } } };

  function show(which: typeof open) {
    setProblem(undefined);
    setOpen(which);
  }

  async function rename(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const title = String(new FormData(event.currentTarget).get("title"));
    setBusy(true);
    try {
      const { data, error } = await api.PATCH("/v1/videos/{id}", { ...path, body: { title } });
      if (!data) return setProblem(error.message);
      setOpen(undefined);
      onRenamed(data);
    } catch {
      setProblem(NO_CONNECTION);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    try {
      const { error, response } = await api.DELETE("/v1/videos/{id}", path);
      // Already gone is what was asked for.
      if (error && response.status !== 404) return setProblem(error.message);
      for (const recording of await listRecordings().catch(() => [])) {
        if (recording.shared?.id === video.id) await updateRecording(recording.id, { shared: undefined });
      }
      setOpen(undefined);
      onDeleted();
    } catch {
      setProblem(NO_CONNECTION);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Menu>
        <MenuTrigger render={<Button variant="icon" aria-label={`More for ${video.title}`} />}>
          <Ellipsis aria-hidden size={20} strokeWidth={1.5} />
        </MenuTrigger>
        <MenuContent className="popup z-10 min-w-40 rounded-control bg-raised p-1 shadow-[0_16px_48px_rgb(0_0_0/0.6)] ring-1 ring-line-strong outline-none">
          <MenuItem className={item} onSelect={() => show("rename")}>
            Rename
          </MenuItem>
          {video.status === "ready" && (
            <MenuItem className={item} render={<a href={`/api/v1/videos/${video.id}/download`} />}>
              Download
            </MenuItem>
          )}
          <MenuItem className={`${item} text-danger`} onSelect={() => show("delete")}>
            Delete
          </MenuItem>
        </MenuContent>
      </Menu>

      <Dialog open={open === "rename"} onOpenChange={(next) => !next && setOpen(undefined)}>
        <DialogBackdrop className={backdrop} />
        <DialogContent className={panel}>
          <DialogTitle className="text-title-3">Rename video</DialogTitle>
          <form onSubmit={(event) => void rename(event)} className="mt-5">
            <TextField
              name="title"
              label="Title"
              defaultValue={video.title}
              autoComplete="off"
              maxLength={200}
              invalidMessage="Enter a title."
              serverError={problem}
              onEdit={() => setProblem(undefined)}
            />
            <div className="mt-6 flex justify-end gap-3">
              <DialogClose render={<Button />}>Cancel</DialogClose>
              <Button type="submit" variant="primary" aria-disabled={busy}>
                Save title
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={open === "delete"} onOpenChange={(next) => !next && setOpen(undefined)}>
        <AlertDialogBackdrop className={backdrop} />
        <AlertDialogContent className={panel}>
          <AlertDialogTitle className="text-title-3">Delete this video?</AlertDialogTitle>
          <AlertDialogDescription className="mt-2 text-text-2">
            <span className="font-medium wrap-anywhere text-text">{video.title}</span>
            <br />
            The link stops working, and it can’t be undone.
          </AlertDialogDescription>
          {problem && (
            <p role="alert" className="mt-3 text-danger">
              {problem}
            </p>
          )}
          <div className="mt-6 flex justify-end gap-3">
            <AlertDialogClose render={<Button />}>Keep it</AlertDialogClose>
            <Button variant="danger" aria-disabled={busy} onClick={() => !busy && void remove()}>
              {busy ? "Deleting…" : "Delete"}
            </Button>
          </div>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
