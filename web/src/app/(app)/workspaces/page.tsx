import { UsersRound } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { LinkButton } from "@/components/link-button";
import { LoadingMark } from "@/components/loading-mark";
import { getWorkspaces } from "@/lib/server-api";
import { NewWorkspace } from "./new-workspace";

export const metadata: Metadata = { title: "Workspaces" };

export default function WorkspacesPage() {
  return (
    <main className="mx-auto w-full max-w-[1440px] flex-1 px-5 pt-6 pb-24 sm:px-10 sm:pt-10">
      <h1 className="page-title mb-3">Workspaces</h1>
      <p className="mb-10 max-w-[62ch] text-text-2">
        Keep a team’s videos in one place. Everyone in a workspace can watch what’s put in it, even private videos.
      </p>
      <Suspense fallback={<LoadingMark />}>
        <Content />
      </Suspense>
    </main>
  );
}

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

async function Content() {
  const all = await getWorkspaces();
  if (!all) {
    return (
      <LinkButton variant="primary" href="/sign-in?next=/workspaces">
        Sign in to see workspaces
      </LinkButton>
    );
  }
  return (
    <>
      {all.length > 0 && (
        <ul className="mb-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {all.map(({ id, name, members, videos }) => (
            <li key={id} className="min-w-0">
              <Link
                href={`/workspaces/${id}`}
                className="block rounded-panel bg-surface p-5 ring-1 ring-line-strong hover:ring-control-line"
              >
                <UsersRound aria-hidden size={20} strokeWidth={1.5} className="text-text-2" />
                <span className="mt-4 block text-title-3 wrap-anywhere">{name}</span>
                <span className="mt-1 block text-small font-normal text-text-2">
                  {count(videos, "video")}, {members === 1 ? "only you" : count(members, "member")}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <NewWorkspace first={all.length === 0} />
    </>
  );
}
