import { StackIcon } from "@phosphor-icons/react/ssr";
import type { Metadata } from "next";
import Link from "next/link";
import { type ReactNode, Suspense } from "react";
import { Blank } from "@/components/blank";
import { IssueRows } from "@/components/issue-rows";
import { LinkButton } from "@/components/link-button";
import { LoadingMark } from "@/components/loading-mark";
import { PageHead } from "@/components/page-head";
import { getMyIssues, getProjects, getWorkspaces } from "@/lib/server-api";
import { NewProject } from "./new-project";
import { ProjectCards } from "./project-cards";

export const metadata: Metadata = { title: "Projects" };

export default function ProjectsPage() {
  return (
    <main className="shell flex-1 pt-3 pb-24">
      <Suspense
        fallback={
          <>
            <Top />
            <LoadingMark />
          </>
        }
      >
        <Content />
      </Suspense>
    </main>
  );
}

function Top({ children }: { children?: ReactNode }) {
  return (
    <PageHead icon={StackIcon} title="Projects">
      {children}
    </PageHead>
  );
}

async function Content() {
  const [projects, mine, organizations] = await Promise.all([getProjects(), getMyIssues(), getWorkspaces()]);
  const signedIn = projects && projects !== "signed-out";
  if (!signedIn || !projects.length) {
    return (
      <>
        <Top />
        <div className="card grid min-h-96 p-5">
          <Blank
            icon={StackIcon}
            title={signedIn ? "Create your first project" : "Report a bug by recording it"}
            action={
              signedIn ? (
                <NewProject organizations={organizations ?? []} />
              ) : (
                <LinkButton variant="primary" href="/sign-in?next=/projects">
                  Sign in to see projects
                </LinkButton>
              )
            }
          >
            A project is like a repository for bugs. Each issue has the video that shows it.
          </Blank>
        </div>
      </>
    );
  }
  const issues = mine && mine !== "signed-out" ? mine : [];
  return (
    <>
      <Top>
        <NewProject organizations={organizations ?? []} />
      </Top>
      {issues.length > 0 && (
        <section aria-labelledby="mine" className="mb-10">
          <h2 id="mine" className="mb-3 flex items-baseline gap-2 font-medium">
            Assigned to you <span className="font-mono text-small text-text-2">{issues.length}</span>
          </h2>
          <div className="card overflow-hidden">
            <IssueRows issues={issues} across />
          </div>
        </section>
      )}
      <section aria-labelledby="all">
        <h2 id="all" className={issues.length ? "mb-3 font-medium" : "sr-only"}>
          All projects
        </h2>
        <ProjectCards projects={projects} />
      </section>
      <p className="mt-6 text-small font-normal text-text-2">
        People and invite links are in{" "}
        <Link href="/organizations" className="text-link text-text">
          your organizations
        </Link>
        .
      </p>
    </>
  );
}
