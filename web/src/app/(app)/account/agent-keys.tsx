"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { Button } from "@/components/button";
import { Confirm } from "@/components/confirm";
import { CopyText } from "@/components/copy-text";
import { LocalTime } from "@/components/local-time";
import { TextField } from "@/components/text-field";
import { type AgentKey, api, NO_CONNECTION } from "@/lib/api";

const code =
  "block overflow-x-auto rounded-control bg-surface p-3 font-mono text-small whitespace-pre ring-1 ring-inset ring-line-strong";

/** Keys that let a coding agent read videos over MCP. */
export function AgentKeys({ keys }: { keys: AgentKey[] }) {
  const router = useRouter();
  const [made, setMade] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const name = String(new FormData(form).get("name"));
    setBusy(true);
    setProblem(undefined);
    const { data, error } = await api
      .POST("/v1/agent-keys", { body: { name } })
      .catch(() => ({ data: undefined, error: undefined }));
    setBusy(false);
    if (!data) return setProblem(error?.message ?? NO_CONNECTION);
    form.reset();
    setMade(data.key);
    router.refresh();
  }

  async function remove(id: string) {
    const { error, response } = await api.DELETE("/v1/agent-keys/{id}", { params: { path: { id } } });
    if (error && response.status !== 404) return error.message;
    router.refresh();
  }

  return (
    <>
      <p className="max-w-[62ch] text-text-2">
        Claude Code, Cursor and other MCP clients can read the handoffs, transcripts, text on screen and comments of every video you
        can watch. They can’t change anything.
      </p>
      {keys.length > 0 && (
        <ul className="mt-5 divide-y divide-line border-y border-line">
          {keys.map(({ id, name, used_at }) => (
            <li key={id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
              <span className="min-w-0 flex-1 wrap-anywhere">{name}</span>
              <span className="text-small font-normal text-text-2">
                {used_at ? <>Used <LocalTime at={used_at} /></> : "Never used"}
              </span>
              <Confirm action="Remove" label={`Remove ${name}`} title={`Remove ${name}?`} onConfirm={() => remove(id)}>
                Whatever uses this key stops working at once.
              </Confirm>
            </li>
          ))}
        </ul>
      )}
      {made && <Setup secret={made} />}
      <form onSubmit={(event) => void create(event)} className="mt-6 max-w-md">
        <TextField
          name="name"
          label="Key name"
          hint="For example, Claude Code on my laptop"
          autoComplete="off"
          maxLength={60}
          invalidMessage="Enter a name."
          serverError={problem}
          onEdit={() => setProblem(undefined)}
        />
        <Button type="submit" className="mt-4" aria-disabled={busy}>
          {busy ? "Creating…" : "Create key"}
        </Button>
      </form>
    </>
  );
}

function Setup({ secret }: { secret: string }) {
  const url = `${location.origin}/api/v1/mcp`;
  const command = `claude mcp add --transport http 8x-capture ${url} --header "Authorization: Bearer ${secret}"`;
  const config = JSON.stringify(
    { mcpServers: { "8x-capture": { url, headers: { Authorization: `Bearer ${secret}` } } } },
    null,
    2,
  );
  return (
    <div role="status" className="mt-6 rounded-panel bg-raised p-5 ring-1 ring-line-strong">
      <p className="font-medium">Your key is ready. Copy it now, we can’t show it again.</p>
      <h3 className="mt-5 mb-2 text-small text-text-2">Claude Code: run this in a terminal</h3>
      <code className={code}>{command}</code>
      <h3 className="mt-5 mb-2 text-small text-text-2">Cursor: add this to .cursor/mcp.json</h3>
      <code className={code}>{config}</code>
      <div className="mt-5 flex flex-wrap gap-3">
        <CopyText text={command}>Copy command</CopyText>
        <CopyText text={config}>Copy Cursor settings</CopyText>
        <CopyText text={secret}>Copy key only</CopyText>
      </div>
    </div>
  );
}
