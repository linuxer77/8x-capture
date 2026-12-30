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
import { Button } from "@/components/button";
import { backdrop, panel } from "@/components/panel";
import { useSignOut } from "@/lib/use-sign-out";

function Problem() {
  return (
    <p role="alert" className="mt-4 text-danger">
      You’re still signed in. The server couldn’t be reached, so try again.
    </p>
  );
}

export function SignOut() {
  const { busy, failed, signOut } = useSignOut("/v1/auth/logout");
  return (
    <>
      <Button className="mt-5" onClick={() => void signOut()} aria-disabled={busy}>
        {busy ? "Signing out…" : "Sign out"}
      </Button>
      {failed && <Problem />}
    </>
  );
}

export function SignOutEverywhere() {
  const { busy, failed, signOut } = useSignOut("/v1/auth/logout-everywhere");
  return (
    <AlertDialog>
      <AlertDialogTrigger
        render={<button type="button" className="text-link mt-3 flex min-h-11 items-center text-text-2 hover:text-text" />}
      >
        Sign out on every device
      </AlertDialogTrigger>
      <AlertDialogBackdrop className={backdrop} />
      <AlertDialogContent className={panel}>
        <AlertDialogTitle className="text-title-3">Sign out on every device?</AlertDialogTitle>
        <AlertDialogDescription className="mt-2 text-text-2">
          You’ll have to sign in again everywhere, here too. Recordings stay on the computers they were made on.
        </AlertDialogDescription>
        {failed && <Problem />}
        <div className="mt-6 flex justify-end gap-3">
          <AlertDialogClose render={<Button />}>Stay signed in</AlertDialogClose>
          <Button onClick={() => void signOut()} aria-disabled={busy}>
            {busy ? "Signing out…" : "Sign out everywhere"}
          </Button>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}
