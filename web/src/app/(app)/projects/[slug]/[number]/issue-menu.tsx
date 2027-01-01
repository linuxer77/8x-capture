"use client";

import { Dialog, DialogBackdrop, DialogClose, DialogContent, DialogTitle } from "@ui-sdk/react/dialog";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@ui-sdk/react/menu";
import { DotsThreeIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useState } from "react";
import { Button } from "@/components/button";
import { item, menu } from "@/components/menu";
import { backdrop, panel } from "@/components/panel";
import { TextArea, TextField } from "@/components/text-field";
import { api, type Issue, NO_CONNECTION, type Plan } from "@/lib/api";
import { issueMarkdown } from "@/lib/notes/text";

type IssueMenuProps = {
  issue: Issue;
  plan?: Plan;
  /** Returns what went wrong, if anything did. */
  onSave: (change: { title: string; details: string }) => Promise<string | undefined>;
};

export function IssueMenu({ issue, plan, onSave }: IssueMenuProps) {
  const router = useRouter();
  const [open, setOpen] = useState<"edit" | "delete">();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();
  const [said, setSaid] = useState<string>();

  useEffect(() => {
    if (!said) return;
    const timer = setTimeout(() => setSaid(undefined), 2500);
    return () => clearTimeout(timer);
  }, [said]);

  const show = (next: typeof open) => {
    setProblem(undefined);
    setOpen(next);
  };

  async function copy() {
    const text = issueMarkdown(issue, plan, location.origin);
    setSaid(await navigator.clipboard.writeText(text).then(() => "Copied", () => "Couldn’t copy"));
  }

  async function run(work: () => Promise<string | undefined>) {
    if (busy) return;
    setBusy(true);
    const failure = await work().catch(() => NO_CONNECTION);
    setBusy(false);
    setProblem(failure);
    if (!failure) setOpen(undefined);
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void run(() => onSave({ title: String(form.get("title")), details: String(form.get("details")) }));
  }

  async function remove() {
    const { project: slug, number } = issue;
    const { error, response } = await api.DELETE("/v1/projects/{slug}/issues/{number}", { params: { path: { slug, number } } });
    if (error && response.status !== 404) return error.message;
    router.push(`/projects/${slug}`);
    router.refresh();
  }

  return (
    <>
      <Menu>
        <MenuTrigger render={<Button variant="icon" aria-label="More for this issue" />}>
          <DotsThreeIcon aria-hidden size={20} weight="bold" />
        </MenuTrigger>
        <MenuContent align="end" className={menu}>
          <MenuItem className={item} onSelect={() => show("edit")}>
            Edit
          </MenuItem>
          <MenuItem className={item} onSelect={() => void copy()}>
            Copy for a coding agent
          </MenuItem>
          {issue.share_id && (
            <MenuItem className={item} render={<Link href={`/v/${issue.share_id}`} />}>
              Open the video’s page
            </MenuItem>
          )}
          {issue.can_delete && (
            <MenuItem className={`${item} text-danger`} onSelect={() => show("delete")}>
              Delete
            </MenuItem>
          )}
        </MenuContent>
      </Menu>
      <span role="status" className={said ? "text-small text-text-2" : "sr-only"}>
        {said}
      </span>
      <Dialog open={open === "edit"} onOpenChange={(next) => !next && !busy && setOpen(undefined)}>
        <DialogBackdrop className={backdrop} />
        <DialogContent className={panel}>
          <DialogTitle className="mb-5 text-title-3">Edit issue</DialogTitle>
          <form onSubmit={save} className="grid gap-5">
            <TextField
              name="title"
              label="Title"
              autoComplete="off"
              maxLength={200}
              defaultValue={issue.title}
              invalidMessage="Enter a title."
              onEdit={() => setProblem(undefined)}
            />
            <TextArea name="details" label="Details" defaultValue={issue.details} />
            <Problem text={problem} />
            <div className="flex justify-end gap-3">
              <DialogClose render={<Button />}>Cancel</DialogClose>
              <Button type="submit" variant="primary" aria-disabled={busy}>
                {busy ? "Saving…" : "Save"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
      <Dialog open={open === "delete"} onOpenChange={(next) => !next && !busy && setOpen(undefined)}>
        <DialogBackdrop className={backdrop} />
        <DialogContent role="alertdialog" className={panel}>
          <DialogTitle className="text-title-3">Delete this issue?</DialogTitle>
          <p className="mt-2 mb-6 text-text-2">Its comments go too. The videos stay with the people who made them.</p>
          <Problem text={problem} />
          <div className="flex justify-end gap-3">
            <DialogClose render={<Button />}>Cancel</DialogClose>
            <Button variant="danger" aria-disabled={busy} onClick={() => void run(remove)}>
              {busy ? "Deleting…" : "Delete"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

function Problem({ text }: { text?: string }) {
  if (!text) return null;
  return (
    <p role="alert" className="text-danger">
      {text}
    </p>
  );
}
