import type { Metadata } from "next";
import { Suspense } from "react";
import { LoadingMark } from "@/components/loading-mark";
import { IssueList } from "./issue-list";
import { openProject } from "./open-project";

export const metadata: Metadata = { title: "Issues" };

export default function IssuesPage({ params }: PageProps<"/projects/[slug]">) {
  return (
    <main className="shell flex-1 pt-6 pb-24">
      <Suspense fallback={<LoadingMark />}>
        <Content params={params} />
      </Suspense>
    </main>
  );
}

async function Content({ params }: Pick<PageProps<"/projects/[slug]">, "params">) {
  return <IssueList {...await openProject(params)} />;
}
