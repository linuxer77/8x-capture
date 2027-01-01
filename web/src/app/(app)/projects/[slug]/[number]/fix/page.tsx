import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { LoadingMark } from "@/components/loading-mark";
import { withNext } from "@/lib/next-path";
import { getIssue, getProject } from "@/lib/server-api";
import { RecordScreen } from "../../../../record/record-screen";

export const metadata: Metadata = { title: "Record the fix" };

export default function FixPage({ params }: PageProps<"/projects/[slug]/[number]/fix">) {
  return (
    <main className="shell flex flex-1 flex-col pt-6 pb-24">
      <Suspense fallback={<LoadingMark />}>
        <Content params={params} />
      </Suspense>
    </main>
  );
}

async function Content({ params }: Pick<PageProps<"/projects/[slug]/[number]/fix">, "params">) {
  const { slug, number } = await params;
  if (!/^[1-9]\d{0,8}$/.test(number)) notFound();
  const [project, issue] = await Promise.all([getProject(slug), getIssue(slug, Number(number))]);
  if (project === "signed-out" || issue === "signed-out") redirect(withNext("/sign-in", `/projects/${slug}/${number}/fix`));
  if (!project || !issue) notFound();
  return (
    <RecordScreen
      key={`${slug} ${number}`}
      target={{ project, areaId: project.areas[0].id, fixes: { number: issue.number, title: issue.title } }}
    />
  );
}
