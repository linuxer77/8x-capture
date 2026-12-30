"use client";

import { Tabs, TabsIndicator, TabsList, TabsPanel, TabsTab } from "@ui-sdk/react/tabs";
import { useRouter } from "next/navigation";
import { type FormEvent, type ReactNode, useState } from "react";
import { Button } from "@/components/button";
import { Confirm } from "@/components/confirm";
import { CopyText } from "@/components/copy-text";
import { LocalTime } from "@/components/local-time";
import { PrismLight } from "@/components/prism-light";
import { TextField } from "@/components/text-field";
import { type AgentKey, api, NO_CONNECTION } from "@/lib/api";

const panel = "prism-rim relative isolate overflow-hidden rounded-video bg-surface";
const code =
  "block rounded-control bg-canvas p-4 font-mono text-small font-normal whitespace-pre-wrap wrap-anywhere ring-1 ring-inset ring-line-strong";

/** Makes the keys that let a coding agent read videos, and shows where they go. */
export function Connect({ keys, url }: { keys: AgentKey[]; url: string }) {
  const router = useRouter();
  const [made, setMade] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const name = String(new FormData(event.currentTarget).get("name"));
    setBusy(true);
    setProblem(undefined);
    const { data, error } = await api
      .POST("/v1/agent-keys", { body: { name } })
      .catch(() => ({ data: undefined, error: undefined }));
    setBusy(false);
    if (!data) return setProblem(error?.message ?? NO_CONNECTION);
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
      <section aria-label="Connect an agent" className={panel}>
        {!keys.length && !made && (
          <PrismLight kind="fan" className="-top-[10%] -right-[20%] left-[35%] h-[60%] mask-b-from-50% opacity-45 max-sm:hidden" />
        )}
        <Step number={1} title="Create a key">
          {made ? (
            <div role="status">
              <p className="mb-4 text-text-2">Your key is ready. Copy it now, we can’t show it again.</p>
              <code className={code}>{made}</code>
              <div className="mt-4 flex flex-wrap gap-3">
                <CopyText text={made}>Copy key</CopyText>
                <Button onClick={() => setMade(undefined)}>Create another key</Button>
              </div>
            </div>
          ) : (
            <form onSubmit={(event) => void create(event)} className="max-w-md">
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
              <Button type="submit" variant="primary" className="mt-4" aria-disabled={busy}>
                {busy ? "Creating…" : "Create key"}
              </Button>
            </form>
          )}
        </Step>
        <div className="border-t border-line">
          <Step number={2} title="Add it to your agent">
            <Clients url={url} secret={made} />
          </Step>
        </div>
      </section>

      {keys.length > 0 && (
        <section aria-labelledby="keys" className={panel}>
          <h2 id="keys" className="border-b border-line px-5 py-4 text-title-3 sm:px-8">
            Your keys
          </h2>
          <ul className="divide-y divide-line px-5 sm:px-8">
            {keys.map(({ id, name, used_at }) => (
              <li key={id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
                <span className="min-w-0 flex-1 basis-40 wrap-anywhere">{name}</span>
                <span className="text-small font-normal text-text-2">
                  {used_at ? (
                    <>
                      Used <LocalTime at={used_at} />
                    </>
                  ) : (
                    "Never used"
                  )}
                </span>
                <Confirm action="Remove" label={`Remove ${name}`} title={`Remove ${name}?`} onConfirm={() => remove(id)}>
                  Whatever uses this key stops working at once.
                </Confirm>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

function Step({ number, title, children }: { number: number; title: string; children: ReactNode }) {
  return (
    <div className="grid gap-x-5 gap-y-4 p-5 sm:grid-cols-[auto_minmax(0,1fr)] sm:p-8">
      <span aria-hidden className="prism-rim grid size-8 place-items-center rounded-control bg-canvas font-mono text-small max-sm:hidden">
        {number}
      </span>
      <div className="min-w-0">
        <h2 className="mb-5 text-title-3 sm:mt-1">{title}</h2>
        {children}
      </div>
    </div>
  );
}

function Clients({ url, secret }: { url: string; secret?: string }) {
  const header = `Bearer ${secret ?? "YOUR_KEY"}`;
  const clients = [
    {
      name: "Claude Code",
      where: "Run this in a terminal.",
      action: "Copy command",
      text: `claude mcp add --transport http 8x-capture ${url} --header "Authorization: ${header}"`,
    },
    {
      name: "Codex",
      where: "Add this to ~/.codex/config.toml.",
      action: "Copy settings",
      text: `[mcp_servers.8x-capture]\nurl = "${url}"\nhttp_headers = { Authorization = "${header}" }`,
    },
    {
      name: "Cursor",
      where: "Add this to ~/.cursor/mcp.json.",
      action: "Copy settings",
      text: JSON.stringify({ mcpServers: { "8x-capture": { url, headers: { Authorization: header } } } }, null, 2),
    },
    {
      name: "Other",
      where: "Any client that can send a header over HTTP works with this address.",
      action: "Copy both",
      text: `${url}\nAuthorization: ${header}`,
    },
  ];
  return (
    <Tabs defaultValue="Claude Code">
      <TabsList
        aria-label="Your agent"
        className="relative flex gap-5 overflow-x-auto overflow-y-hidden border-b border-line [scrollbar-width:none]"
      >
        {clients.map(({ name }) => (
          <TabsTab
            key={name}
            value={name}
            className="h-11 shrink-0 text-small font-medium text-text-2 transition-colors duration-(--dur-fast) hover:text-text aria-selected:text-text"
          >
            {name}
          </TabsTab>
        ))}
        <TabsIndicator className="prism-line absolute bottom-0 left-(--active-tab-left) h-0.5 w-(--active-tab-width) transition-[left,width] duration-(--dur-base) ease-out motion-reduce:transition-none" />
      </TabsList>
      {clients.map(({ name, where, action, text }) => (
        <TabsPanel key={name} value={name} className="pt-5">
          <p className="mb-3 text-text-2">
            {where} {!secret && "Put your key where it says YOUR_KEY. A new key is filled in for you."}
          </p>
          <code className={code}>{text}</code>
          <div className="mt-4">
            <CopyText variant={secret ? "primary" : undefined} text={text}>
              {action}
            </CopyText>
          </div>
        </TabsPanel>
      ))}
    </Tabs>
  );
}
