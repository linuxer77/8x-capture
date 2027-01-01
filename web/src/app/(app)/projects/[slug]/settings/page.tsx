import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { LoadingMark } from "@/components/loading-mark";
import { openProject } from "../open-project";
import { ProjectSettings } from "./project-settings";

export const metadata: Metadata = { title: "Project settings" };

export default function ProjectSettingsPage({ params }: PageProps<"/projects/[slug]/settings">) {
  return (
    <main className="shell flex-1 pt-6 pb-24">
      <Suspense fallback={<LoadingMark />}>
        <Content params={params} />
      </Suspense>
    </main>
  );
}

async function Content({ params }: Pick<PageProps<"/projects/[slug]/settings">, "params">) {
  const { project } = await openProject(params, "/settings");
  if (!project.people.some((person) => person.you && person.manages)) notFound();
  return <ProjectSettings project={project} />;
}
