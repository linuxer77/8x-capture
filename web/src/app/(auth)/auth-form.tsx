"use client";

import { useRef, useState, type SubmitEvent } from "react";
import { Button } from "@/components/button";
import { PasswordField, TextField } from "@/components/text-field";
import { api } from "@/lib/api";
import type { components } from "@/lib/api-types";
import { useLoaded } from "@/lib/use-loaded";

type Problem = Pick<components["schemas"]["ErrorBody"], "message" | "field">;

const OFFLINE: Problem = { message: "Couldn’t reach the server. Check your connection, then try again." };

type AuthFormProps = { mode: "sign-in" | "sign-up"; next: string };

export function AuthForm({ mode, next }: AuthFormProps) {
  const form = useRef<HTMLFormElement>(null);
  const [problem, setProblem] = useState<Problem>();
  const [sending, setSending] = useState(false);
  const loaded = useLoaded();
  const isNew = mode === "sign-up";

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending) return;
    const values = new FormData(event.currentTarget);
    const read = (name: string) => String(values.get(name) ?? "");
    setSending(true);
    setProblem(undefined);

    const failure = await send(
      isNew
        ? () => api.POST("/v1/auth/signup", { body: { name: read("name"), email: read("email"), password: read("password") } })
        : () => api.POST("/v1/auth/login", { body: { email: read("email"), password: read("password") } }),
    );
    if (!failure) {
      // A full load. Otherwise Next.js keeps this page, and the password in it,
      // hidden in memory.
      window.location.replace(next);
      return;
    }
    setSending(false);
    setProblem(failure);
    const target = failure.field ?? (isNew ? undefined : "password");
    if (target) form.current?.querySelector<HTMLInputElement>(`input[name="${target}"]`)?.focus();
  }

  const errorFor = (field: string) => (problem?.field === field ? problem.message : undefined);
  const clear = () => setProblem(undefined);

  return (
    <form ref={form} onSubmit={submit} className="grid gap-5">
      {problem && !problem.field && (
        <p role="alert" className="text-danger">
          {problem.message}
        </p>
      )}
      {isNew && (
        <TextField
          name="name"
          label="Name"
          autoComplete="name"
          maxLength={80}
          invalidMessage="Enter your name."
          serverError={errorFor("name")}
          onEdit={clear}
        />
      )}
      <TextField
        name="email"
        label="Email"
        type="email"
        autoComplete={isNew ? "email" : "username"}
        maxLength={254}
        invalidMessage="Enter an email like name@example.com."
        serverError={errorFor("email")}
        onEdit={clear}
      />
      <PasswordField
        name="password"
        label="Password"
        isNew={isNew}
        invalidMessage={isNew ? "Use at least 10 characters." : "Enter your password."}
        serverError={errorFor("password")}
        hint={isNew ? "At least 10 characters. Passwords can’t be reset yet, so keep it somewhere safe." : undefined}
        onEdit={clear}
      />
      <Button type="submit" variant="primary" className="mt-1 h-11 w-full" disabled={!loaded} aria-disabled={sending}>
        {isNew ? (sending ? "Creating account…" : "Create account") : sending ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  );
}

async function send(
  request: () => Promise<{ response: Response; error?: components["schemas"]["ErrorBody"] }>,
): Promise<Problem | undefined> {
  try {
    const { response, error } = await request();
    if (response.ok) return undefined;
    return error?.message ? error : OFFLINE;
  } catch {
    return OFFLINE;
  }
}
