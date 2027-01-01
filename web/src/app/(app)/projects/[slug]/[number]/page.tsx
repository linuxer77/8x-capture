import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { LoadingMark } from "@/components/loading-mark";
import { withNext } from "@/lib/next-path";
import { getIssue, getProject, getShared } from "@/lib/server-api";
import { IssueView } from "./issue-view";

export const metadata: Metadata = { title: "Issue" };

export default function IssuePage({ params }: PageProps<"/projects/[slug]/[number]">) {
  return (
    <main className="shell flex-1 pt-6 pb-24">
      <Suspense fallback={<LoadingMark />}>
        <Content params={params} />
      </Suspense>
    </main>
  );
}

async function Content({ params }: Pick<PageProps<"/projects/[slug]/[number]">, "params">) {
  const { slug, number } = await params;
  if (!/^[1-9]\d{0,8}$/.test(number)) notFound();
  const [project, issue] = await Promise.all([getProject(slug), getIssue(slug, Number(number))]);
  if (project === "signed-out" || issue === "signed-out") redirect(withNext("/sign-in", `/projects/${slug}/${number}`));
  if (!project || !issue) notFound();
  const video = issue.share_id ? await getShared(issue.share_id) : null;
  return (
    <IssueView key={`${slug} ${number}`} project={project} first={issue} video={video === "locked" ? null : video} />
  );
}
