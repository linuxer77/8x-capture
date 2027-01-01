import { PlayIcon } from "@phosphor-icons/react/ssr";
import type { Metadata } from "next";
import { Suspense } from "react";
import { Blank } from "@/components/blank";
import { IssueState } from "@/components/issue-state";
import { LinkButton } from "@/components/link-button";
import { LoadingMark } from "@/components/loading-mark";
import { LocalTime } from "@/components/local-time";
import { Poster } from "@/components/poster";
import { Card, grid } from "../../../library/card";
import { openProject } from "../open-project";

export const metadata: Metadata = { title: "Videos" };

export default function ProjectVideosPage({ params }: PageProps<"/projects/[slug]/videos">) {
  return (
    <main className="shell flex-1 pt-6 pb-24">
      <Suspense fallback={<LoadingMark />}>
        <Content params={params} />
      </Suspense>
    </main>
  );
}

/** What every issue looks like. Each one opens its issue. */
async function Content({ params }: Pick<PageProps<"/projects/[slug]/videos">, "params">) {
  const { project, issues } = await openProject(params, "/videos");
  const shown = issues.filter((issue) => issue.share_id);
  if (!shown.length) {
    return (
      <div className="card grid min-h-96 p-5">
        <Blank
          icon={PlayIcon}
          title="No videos yet"
          action={
            <LinkButton variant="primary" href={`/projects/${project.slug}/new`}>
              New issue
            </LinkButton>
          }
        >
          Record an issue, and its video is here too.
        </Blank>
      </div>
    );
  }
  return (
    <>
      <h1 className="sr-only">Videos in {project.name}</h1>
      <ul className={grid}>
        {shown.map((issue) => (
          <Card
            key={issue.number}
            href={`/projects/${project.slug}/${issue.number}`}
            title={issue.title}
            picture={issue.has_poster && issue.share_id && <Poster shareId={issue.share_id} />}
            details={
              <>
                <span className="flex items-center gap-1.5">
                  <IssueState done={issue.done} />#{issue.number}
                </span>
                <span>{issue.reporter_name}</span>
              </>
            }
            date={<span className="inline-block first-letter:uppercase"><LocalTime at={issue.created_at} /></span>}
          />
        ))}
      </ul>
    </>
  );
}
