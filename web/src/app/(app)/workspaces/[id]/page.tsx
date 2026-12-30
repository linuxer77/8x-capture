import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { LinkButton } from "@/components/link-button";
import { LoadingMark } from "@/components/loading-mark";
import { withNext } from "@/lib/next-path";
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
  const { id } = await params;
  const workspace = await getWorkspace(id);
  if (!workspace) notFound();
  if (workspace === "signed-out") {
    return (
      <>
        <h1 className="page-title">Sign in to see this workspace</h1>
        <p className="mt-3 mb-6 text-text-2">Only its members can open it.</p>
        <LinkButton variant="primary" href={withNext("/sign-in", `/workspaces/${id}`)}>
          Sign in
        </LinkButton>
      </>
    );
  }
  return <WorkspaceView workspace={workspace} />;
}
