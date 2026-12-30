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
import { backdrop, panel } from "@/components/panel";
import { NO_CONNECTION } from "@/lib/api";

type ConfirmProps = {
  /** The button that opens it, and the one that does it. */
  action: string;
  /** Instead of `action`, while it's being done. */
  doing?: string;
  /** Secondary when nothing is lost for good. */
  variant?: "danger" | "secondary";
  /** For screen readers, when `action` alone isn't clear. */
  label?: string;
  title: string;
  children: string;
  /** Returns what went wrong, if anything did. */
  onConfirm: () => Promise<string | undefined>;
};

export function Confirm({ action, doing = "Removing…", variant = "danger", label, title, children, onConfirm }: ConfirmProps) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();

  async function confirm() {
    if (busy) return;
    setBusy(true);
    const failure = await onConfirm().catch(() => NO_CONNECTION);
    setBusy(false);
    setProblem(failure);
    if (!failure) setOpen(false);
  }

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setProblem(undefined);
      }}
    >
      <AlertDialogTrigger render={<Button variant={variant} aria-label={label} />}>{action}</AlertDialogTrigger>
      <AlertDialogBackdrop className={backdrop} />
      <AlertDialogContent className={panel}>
        <AlertDialogTitle className="text-title-3 wrap-anywhere">{title}</AlertDialogTitle>
        <AlertDialogDescription className="mt-2 text-text-2">{children}</AlertDialogDescription>
        {problem && (
          <p role="alert" className="mt-3 text-danger">
            {problem}
          </p>
        )}
        <div className="mt-6 flex justify-end gap-3">
          <AlertDialogClose render={<Button />}>Cancel</AlertDialogClose>
          <Button
            variant={variant === "danger" ? "danger" : "primary"}
            aria-disabled={busy}
            onClick={() => void confirm()}
          >
            {busy ? doing : action}
          </Button>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}
