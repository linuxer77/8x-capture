"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useState, useTransition } from "react";
import { Button } from "@/components/button";
import { PasswordField } from "@/components/text-field";
import { api } from "@/lib/api";
import { useLoaded } from "@/lib/use-loaded";

/** Asks for the password. Says nothing about the video. */
export function Locked({ shareId }: { shareId: string }) {
  const router = useRouter();
  const loaded = useLoaded();
  const [problem, setProblem] = useState<string>();
  const [checking, setChecking] = useState(false);
  const [opening, open] = useTransition();
  const busy = checking || opening;

  async function unlock(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const password = String(new FormData(event.currentTarget).get("password"));
    setChecking(true);
    const { response, error } = await api
      .POST("/v1/share/{share_id}/unlock", { params: { path: { share_id: shareId } }, body: { password } })
      .catch(() => ({ response: undefined, error: undefined }));
    setChecking(false);
    // If it's gone in the meantime, the page itself says so.
    if (response?.ok || response?.status === 404) open(() => router.refresh());
    else setProblem(error?.message ?? "That didn’t reach the server. Check your connection, then try again.");
  }

  return (
    <form onSubmit={(event) => void unlock(event)} className="mx-auto mt-[16dvh] max-w-[25rem]">
      <h1 className="text-title-2">This video has a password</h1>
      <p className="mt-3 text-text-2">Whoever sent you the link can tell you what it is.</p>
      <div className="mt-6">
        <PasswordField
          name="password"
          label="Password"
          invalidMessage="Enter the password."
          serverError={problem}
          onEdit={() => setProblem(undefined)}
        />
      </div>
      <Button type="submit" variant="primary" disabled={!loaded} aria-disabled={busy} className="mt-5 w-full">
        {busy ? "Opening…" : "Watch video"}
      </Button>
    </form>
  );
}
