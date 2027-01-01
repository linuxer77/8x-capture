import { PlugsConnectedIcon } from "@phosphor-icons/react/ssr";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { Suspense } from "react";
import { CopyText } from "@/components/copy-text";
import { LinkButton } from "@/components/link-button";
import { LoadingMark } from "@/components/loading-mark";
import { PageHead } from "@/components/page-head";
import { getAgentKeys, getUser } from "@/lib/server-api";
import { Connect } from "./connect";

export const metadata: Metadata = { title: "MCP" };

/** The same ones that the server offers. */
const tools = [
  { name: "list_videos", what: "Your newest videos, or those that mention a word" },
  { name: "get_handoff", what: "The goal, the steps, the checks and the open questions" },
  { name: "get_transcript", what: "Everything said, with times" },
  { name: "get_screen_text", what: "Errors, file names and code that were on screen" },
  { name: "list_issues", what: "Issues assigned to you, or open in a project" },
  { name: "get_issue", what: "What was reported, the comments and the video" },
  { name: "get_comments", what: "What people said about it" },
];

const prompts = [
  "Pick up the newest 8x Capture issue assigned to me, and fix it in this project.",
  "Read the handoff of my newest 8x Capture video and make the changes in this project.",
  "Look for an error on screen in my newest 8x Capture videos, and find what causes it here.",
  "Read the comments on my newest 8x Capture video and list what’s still open.",
];

export default function McpPage() {
  return (
    <main className="shell flex-1 pt-3 pb-24">
      <PageHead
        icon={PlugsConnectedIcon}
        title="MCP"
        about="Let your coding agent read your videos and issues. It can’t change anything."
      />
      <div className="grid max-w-[48rem] gap-8">
        <Suspense fallback={<LoadingMark />}>
          <Keys />
        </Suspense>
        <section aria-labelledby="ask">
          <h2 id="ask" className="mb-3 font-medium">
            Then ask your agent
          </h2>
          <ul className="card divide-y divide-line">
            {prompts.map((prompt) => (
              <li key={prompt} className="flex items-center gap-4 py-2 pr-2 pl-4">
                <p className="min-w-0 flex-1 text-text-2">{prompt}</p>
                <CopyText variant="quiet" text={prompt}>
                  Copy
                </CopyText>
              </li>
            ))}
          </ul>
        </section>
        <section aria-labelledby="tools">
          <h2 id="tools" className="mb-3 font-medium">
            What it can read
          </h2>
          <dl className="card divide-y divide-line px-4">
            {tools.map(({ name, what }) => (
              <div key={name} className="flex items-baseline justify-between gap-x-6 gap-y-1 py-3 max-sm:flex-col">
                <dt className="shrink-0 font-mono text-small">{name}</dt>
                <dd className="text-text-2 sm:text-right">{what}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </main>
  );
}

async function Keys() {
  const [user, keys, sent] = await Promise.all([getUser(), getAgentKeys(), headers()]);
  if (!user) {
    return (
      <section className="card p-5">
        <h2 className="text-title-3">Connect your coding agent</h2>
        <p className="mt-1 mb-5 text-text-2">It works with Claude Code, Codex, Cursor and other MCP clients.</p>
        <LinkButton variant="primary" href="/sign-in?next=/mcp">
          Sign in to connect
        </LinkButton>
      </section>
    );
  }
  const host = sent.get("x-forwarded-host") ?? sent.get("host");
  const scheme = sent.get("x-forwarded-proto") ?? "http";
  return <Connect keys={keys} url={`${scheme}://${host}/api/v1/mcp`} />;
}
