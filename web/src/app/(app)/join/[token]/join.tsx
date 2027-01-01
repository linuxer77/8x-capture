"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/button";
import { api, NO_CONNECTION } from "@/lib/api";

export function Join({ token, workspace }: { token: string; workspace: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();

  async function join() {
    if (busy) return;
    setBusy(true);
    setProblem(undefined);
    try {
      const { error } = await api.POST("/v1/invites/{token}", { params: { path: { token } } });
      if (!error) return router.push(`/organizations/${workspace}`);
      setProblem(error.message);
    } catch {
      setProblem(NO_CONNECTION);
    }
    setBusy(false);
  }

  return (
    <>
      <Button variant="primary" className="mt-6" aria-disabled={busy} onClick={() => void join()}>
        {busy ? "Joining…" : "Join organization"}
      </Button>
      {problem && (
        <p role="alert" className="mt-3 text-danger">
          {problem}
        </p>
      )}
    </>
  );
}
