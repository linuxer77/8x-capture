import { FileText, ListChecks, ListVideo, MessageSquare, ScanText } from "lucide-react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { Suspense } from "react";
import { CopyText } from "@/components/copy-text";
import { LinkButton } from "@/components/link-button";
import { LoadingMark } from "@/components/loading-mark";
import { PrismLight } from "@/components/prism-light";
import { getAgentKeys, getUser } from "@/lib/server-api";
import { Connect } from "./connect";

export const metadata: Metadata = { title: "MCP" };

/** The same five that the server offers. */
const tools = [
  { icon: ListVideo, name: "list_videos", what: "Your newest videos and your workspaces’, or only those that mention a word" },
  { icon: ListChecks, name: "get_handoff", what: "The goal, the steps, the checks and the open questions" },
  { icon: FileText, name: "get_transcript", what: "Everything said, with times" },
  { icon: ScanText, name: "get_screen_text", what: "Errors, file names and code that were on screen" },
  { icon: MessageSquare, name: "get_comments", what: "What people said about it" },
];

const prompts = [
  "Read the handoff of my newest 8x Capture video and make the changes in this project.",
  "Look for an error on screen in my newest 8x Capture videos, and find what causes it here.",
  "Read the comments on my newest 8x Capture video and list what’s still open.",
];

export default function McpPage() {
  return (
    <main className="mx-auto w-full max-w-[90rem] flex-1 px-5 pt-6 pb-24 sm:px-10 sm:pt-10">
      <h1 className="page-title flex min-h-11 items-center">MCP</h1>
      <p className="mt-2 mb-8 max-w-[62ch] text-text-2">
        Let your coding agent read your videos, so you don’t have to explain a bug twice.
      </p>
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="grid min-w-0 gap-6">
          <Suspense fallback={<LoadingMark />}>
            <Keys />
          </Suspense>
          <section aria-labelledby="ask" className="prism-rim overflow-hidden rounded-video bg-surface">
            <h2 id="ask" className="border-b border-line px-5 py-4 text-title-3 sm:px-8">
              Then ask your agent
            </h2>
            <ul className="divide-y divide-line px-5 sm:px-8">
              {prompts.map((prompt) => (
                <li key={prompt} className="flex flex-wrap items-center gap-x-6 gap-y-3 py-4">
                  <p className="min-w-0 flex-1 basis-60">{prompt}</p>
                  <CopyText text={prompt}>Copy</CopyText>
                </li>
              ))}
            </ul>
          </section>
        </div>
        <section aria-labelledby="tools" className="prism-rim overflow-hidden rounded-video bg-surface xl:sticky xl:top-10">
          <h2 id="tools" className="border-b border-line px-5 py-4 text-title-3">
            What it can read
          </h2>
          <ul className="grid gap-5 p-5 sm:max-xl:grid-cols-2">
            {tools.map(({ icon: Icon, name, what }) => (
              <li key={name} className="flex gap-3">
                <Icon aria-hidden size={20} strokeWidth={1.5} className="shrink-0 text-text-2" />
                <div className="min-w-0">
                  <h3 className="font-mono text-small">{name}</h3>
                  <p className="mt-1 text-text-2">{what}</p>
                </div>
              </li>
            ))}
          </ul>
          <p className="border-t border-line p-5 text-small font-normal text-text-2">
            It only reads, and only the videos you can watch. It can’t change or delete anything.
          </p>
        </section>
      </div>
    </main>
  );
}

async function Keys() {
  const [user, keys, sent] = await Promise.all([getUser(), getAgentKeys(), headers()]);
  if (!user) {
    return (
      <section className="prism-rim relative isolate overflow-hidden rounded-video bg-surface p-6 sm:p-10">
        <PrismLight kind="fan" className="-inset-y-[20%] -right-[20%] left-[35%] opacity-45 max-sm:hidden" />
        <h2 className="text-title-2">Connect your coding agent</h2>
        <p className="mt-3 mb-8 max-w-[36ch] text-text-2">It works with Claude Code, Codex, Cursor and other MCP clients.</p>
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
