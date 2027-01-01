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
import { DotsThreeIcon } from "@phosphor-icons/react/ssr";
import { type FormEvent, type ReactNode, useState } from "react";
import { Button } from "@/components/button";
import { InWorkspace } from "@/components/in-workspace";
import { item, menu } from "@/components/menu";
import { backdrop, panel } from "@/components/panel";
import { TextField } from "@/components/text-field";
import { api, NO_CONNECTION, type OwnVideo } from "@/lib/api";
import { listRecordings, updateRecording } from "@/lib/recorder/store";

type VideoActionsProps = {
  video: OwnVideo;
  /** After a new title or workspace. */
  onRenamed: (video: OwnVideo) => void;
  onDeleted: () => void;
  /** Without an edge, in a list. */
  bare?: boolean;
  /** More menu items, before the ones every video has. */
  children?: ReactNode;
};

export function VideoActions({ video, onRenamed, onDeleted, bare, children }: VideoActionsProps) {
  const [open, setOpen] = useState<"rename" | "delete" | "workspace">();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();
  const [original, setOriginal] = useState(false);
  const path = { params: { path: { id: video.id } } };

  function show(which: typeof open) {
    setProblem(undefined);
    setOpen(which);
  }

  async function askToDelete() {
    const local = await listRecordings().catch(() => []);
    setOriginal(local.some(({ shared }) => shared?.id === video.id));
    show("delete");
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
        <MenuTrigger render={<Button variant={bare ? "bare" : "icon"} aria-label={`More for ${video.title}`} />}>
          <DotsThreeIcon aria-hidden size={bare ? 18 : 20} weight="bold" />
        </MenuTrigger>
        <MenuContent align="end" className={menu}>
          {children}
          <MenuItem className={item} onSelect={() => show("rename")}>
            Rename
          </MenuItem>
          {video.status === "ready" && (
            <MenuItem className={item} onSelect={() => show("workspace")}>
              {video.workspace_id ? "Change organization" : "Add to organization"}
            </MenuItem>
          )}
          {video.status === "ready" && (
            <MenuItem className={item} render={<a href={`/api/v1/videos/${video.id}/download`} />}>
              Download
            </MenuItem>
          )}
          <MenuItem className={`${item} text-danger`} onSelect={() => void askToDelete()}>
            Delete
          </MenuItem>
        </MenuContent>
      </Menu>

      {open === "workspace" && (
        <InWorkspace
          video={video}
          onClose={() => setOpen(undefined)}
          onChanged={(next) => {
            setOpen(undefined);
            onRenamed(next);
          }}
        />
      )}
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
          <AlertDialogTitle className="text-title-3">Delete uploaded copy?</AlertDialogTitle>
          <AlertDialogDescription className="mt-2 text-text-2">
            <span className="font-medium wrap-anywhere text-text">{video.title}</span>
            <br />
            {original
              ? "The link stops working. The original stays on this computer."
              : "The link stops working, and it can’t be undone."}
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
