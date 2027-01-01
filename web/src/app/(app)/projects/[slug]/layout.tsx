import Link from "next/link";
import { type ReactNode, Suspense } from "react";
import { Faces } from "@/components/faces";
import { ProjectTile } from "@/components/project-tile";
import { getIssues, getProject } from "@/lib/server-api";
import { ProjectTabs } from "./project-tabs";

type Props = { children: ReactNode; params: Promise<{ slug: string }> };

/** Like a repository: whose it is, its name, and its parts. It stays while someone is anywhere in the project. */
export default function ProjectLayout({ children, params }: Props) {
  return (
    <>
      <div className="border-b border-line">
        <div className="shell min-h-[6.25rem]">
          <Suspense>
            <Head params={params} />
          </Suspense>
        </div>
      </div>
      {children}
    </>
  );
}

async function Head({ params }: Pick<Props, "params">) {
  const { slug } = await params;
  const [project, issues] = await Promise.all([getProject(slug), getIssues(slug)]).catch(() => [null, null]);
  // The page below says what's wrong.
  if (!project || project === "signed-out" || !issues || issues === "signed-out") return null;
  const names = project.people.map((person) => person.name);
  return (
    <>
      <div className="flex min-h-14 items-center justify-between gap-6">
        <p className="flex min-w-0 items-center gap-2 text-title-3">
          <Link href={`/organizations/${project.workspace_id}`} className="truncate rounded-small font-normal text-text-2 hover:text-text">
            {project.workspace_name}
          </Link>
          <span aria-hidden className="font-normal text-text-3">
            /
          </span>
          <Link href={`/projects/${slug}`} className="flex min-w-0 items-center gap-2 rounded-small">
            <ProjectTile small slug={slug} name={project.name} />
            <span className="truncate">{project.name}</span>
          </Link>
        </p>
        <span title={names.join(", ")} className="shrink-0 max-sm:hidden">
          <span className="sr-only">In this project: {names.join(", ")}</span>
          <Faces names={names} total={names.length} />
        </span>
      </div>
      <ProjectTabs
        slug={slug}
        open={issues.filter((issue) => !issue.done).length}
        videos={issues.filter((issue) => issue.share_id).length}
        manages={project.people.some((person) => person.you && person.manages)}
      />
    </>
  );
}
