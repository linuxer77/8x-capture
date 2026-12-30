"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { Button } from "@/components/button";
import { TextField } from "@/components/text-field";
import { api, NO_CONNECTION } from "@/lib/api";

export function NewWorkspace({ first }: { first: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const name = String(new FormData(event.currentTarget).get("name"));
    setBusy(true);
    setProblem(undefined);
    const { data, error } = await api
      .POST("/v1/workspaces", { body: { name } })
      .catch(() => ({ data: undefined, error: undefined }));
    if (data) return router.push(`/workspaces/${data.id}`);
    setBusy(false);
    setProblem(error?.message ?? NO_CONNECTION);
  }

  return (
    <section className="max-w-md">
      <h2 className="mb-4 text-title-3">{first ? "Create your first workspace" : "New workspace"}</h2>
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
        <Button type="submit" variant="primary" className="mt-4" aria-disabled={busy}>
          {busy ? "Creating…" : "Create workspace"}
        </Button>
      </form>
    </section>
  );
}
