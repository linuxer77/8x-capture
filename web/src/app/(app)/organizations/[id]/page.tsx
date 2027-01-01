import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { LinkButton } from "@/components/link-button";
import { LoadingMark } from "@/components/loading-mark";
import { withNext } from "@/lib/next-path";
import { getProjects, getWorkspace } from "@/lib/server-api";
import { OrganizationView } from "./organization-view";

export const metadata: Metadata = { title: "Organization" };

export default function OrganizationPage({ params }: PageProps<"/organizations/[id]">) {
  return (
    <main className="flex-1 pb-24">
      <Suspense
        fallback={
          <div className="shell pt-6">
            <LoadingMark />
          </div>
        }
      >
        <Content params={params} />
      </Suspense>
    </main>
  );
}

async function Content({ params }: Pick<PageProps<"/organizations/[id]">, "params">) {
  const { id } = await params;
  const [workspace, projects] = await Promise.all([getWorkspace(id), getProjects()]);
  if (!workspace) notFound();
  if (workspace === "signed-out") {
    return (
      <div className="shell pt-6">
        <h1 className="page-title">Sign in to see this organization</h1>
        <p className="mt-3 mb-6 text-text-2">Only its members can open it.</p>
        <LinkButton variant="primary" href={withNext("/sign-in", `/organizations/${id}`)}>
          Sign in
        </LinkButton>
      </div>
    );
  }
  const own = projects && projects !== "signed-out" ? projects.filter((project) => project.workspace_id === id) : [];
  return <OrganizationView workspace={workspace} projects={own} />;
}
