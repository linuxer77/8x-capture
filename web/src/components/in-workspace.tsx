"use client";

import { Dialog, DialogBackdrop, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@ui-sdk/react/dialog";
import { useEffect, useState } from "react";
import { Button } from "@/components/button";
import { Choice } from "@/components/choice";
import { LinkButton } from "@/components/link-button";
import { backdrop, panel } from "@/components/panel";
import { api, NO_CONNECTION, type OwnVideo, type WorkspaceSummary } from "@/lib/api";

type InWorkspaceProps = { video: OwnVideo; onClose: () => void; onChanged: (video: OwnVideo) => void };

const NONE = "none";

/** Puts a video in an organization, or takes it out. */
export function InWorkspace({ video, onClose, onChanged }: InWorkspaceProps) {
  const [all, setAll] = useState<WorkspaceSummary[]>();
  const [chosen, setChosen] = useState(video.workspace_id ?? NONE);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();

  useEffect(() => {
    void api
      .GET("/v1/workspaces")
      .then(({ data, error }) => {
        if (!data) return setProblem(error?.message ?? NO_CONNECTION);
        setAll(data);
        if (!video.workspace_id && data[0]) setChosen(data[0].id);
      })
      .catch(() => setProblem(NO_CONNECTION));
  }, [video.workspace_id]);

  async function save() {
    if (busy) return;
    setBusy(true);
    setProblem(undefined);
    const { data, error } = await api
      .PUT("/v1/videos/{id}/workspace", {
        params: { path: { id: video.id } },
        body: { workspace_id: chosen === NONE ? null : chosen },
      })
      .catch(() => ({ data: undefined, error: undefined }));
    setBusy(false);
    if (data) onChanged(data);
    else setProblem(error?.message ?? NO_CONNECTION);
  }

  const none = all?.length === 0;
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogBackdrop className={backdrop} />
      <DialogContent className={panel}>
        <DialogTitle className="text-title-3">{none ? "You’re not in an organization yet" : "Choose an organization"}</DialogTitle>
        <DialogDescription className="mt-2 text-text-2">
          {none
            ? "An organization keeps a team’s videos together. Create one and invite people with a link."
            : "Everyone in it can watch this video, even when it’s private or has a password."}
        </DialogDescription>
        {!none && all && (
          <div className="mt-5">
            <Choice
              label="Organization"
              value={chosen}
              onChange={setChosen}
              items={[...all.map(({ id, name }) => ({ value: id, label: name })), { value: NONE, label: "No organization" }]}
            />
          </div>
        )}
        {problem && (
          <p role="alert" className="mt-3 text-danger">
            {problem}
          </p>
        )}
        <div className="mt-6 flex justify-end gap-3">
          <DialogClose render={<Button />}>Cancel</DialogClose>
          {none ? (
            <LinkButton href="/organizations" variant="primary">
              Create an organization
            </LinkButton>
          ) : (
            <Button variant="primary" aria-disabled={busy || !all} onClick={() => all && void save()}>
              {busy ? "Saving…" : "Save"}
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
