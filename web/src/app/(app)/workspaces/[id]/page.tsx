import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { LinkButton } from "@/components/link-button";
import { LoadingMark } from "@/components/loading-mark";
import { getWorkspace } from "@/lib/server-api";
import { WorkspaceView } from "./workspace-view";

export const metadata: Metadata = { title: "Workspace" };

export default function WorkspacePage({ params }: PageProps<"/workspaces/[id]">) {
  return (
    <main className="mx-auto w-full max-w-[1440px] flex-1 px-5 pt-6 pb-24 sm:px-10 sm:pt-10">
      <Suspense fallback={<LoadingMark />}>
        <Content params={params} />
      </Suspense>
    </main>
  );
}

async function Content({ params }: Pick<PageProps<"/workspaces/[id]">, "params">) {
  const workspace = await getWorkspace((await params).id);
  if (!workspace) notFound();
  if (workspace === "signed-out") return <LinkButton href="/sign-in?next=/workspaces">Sign in</LinkButton>;
  return <WorkspaceView workspace={workspace} />;
}
