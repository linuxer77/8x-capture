"use client";

import { Dialog, DialogBackdrop, DialogClose, DialogContent, DialogTitle, DialogTrigger } from "@ui-sdk/react/dialog";
import { PlusIcon } from "@phosphor-icons/react/ssr";
import { useRouter } from "next/navigation";
import { type FormEvent, type ReactNode, useState } from "react";
import { Button } from "@/components/button";
import { backdrop, panel } from "@/components/panel";
import { TextField } from "@/components/text-field";
import { api, NO_CONNECTION } from "@/lib/api";

export function NewOrganizationButton() {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    // It stays open until the answer is in, so that Cancel never comes too late.
    <Dialog open={open} onOpenChange={(next) => !busy && setOpen(next)}>
      <DialogTrigger render={<Button variant="primary" />}>
        <PlusIcon aria-hidden size={16} />
        New organization
      </DialogTrigger>
      <DialogBackdrop className={backdrop} />
      <DialogContent className={panel}>
        <DialogTitle className="mb-5 text-title-3">New organization</DialogTitle>
        <NewOrganization
          onBusy={setBusy}
          onCreated={() => setOpen(false)}
          cancel={<DialogClose render={<Button aria-disabled={busy} />}>Cancel</DialogClose>}
        />
      </DialogContent>
    </Dialog>
  );
}

type NewOrganizationProps = { cancel?: ReactNode; onBusy?: (busy: boolean) => void; onCreated?: () => void };

export function NewOrganization({ cancel, onBusy, onCreated }: NewOrganizationProps) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const name = String(new FormData(event.currentTarget).get("name"));
    setBusy(true);
    onBusy?.(true);
    setProblem(undefined);
    const { data, error } = await api
      .POST("/v1/workspaces", { body: { name } })
      .catch(() => ({ data: undefined, error: undefined }));
    // Also when it worked: going back shows this page as it was left.
    setBusy(false);
    onBusy?.(false);
    if (data) {
      onCreated?.();
      router.push(`/organizations/${data.id}`);
      // So that it's in the list when they go back.
      return router.refresh();
    }
    setProblem(error?.message ?? NO_CONNECTION);
  }

  return (
    <form onSubmit={(event) => void create(event)}>
      <TextField
        name="name"
        label="Name"
        autoComplete="off"
        maxLength={60}
        invalidMessage="Enter a name."
        serverError={problem}
        onEdit={() => setProblem(undefined)}
      />
      <div className={`mt-5 flex gap-3 ${cancel ? "justify-end" : ""}`}>
        {cancel}
        <Button type="submit" variant="primary" aria-disabled={busy}>
          {busy ? "Creating…" : "Create organization"}
        </Button>
      </div>
    </form>
  );
}
