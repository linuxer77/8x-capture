import type { Metadata } from "next";
import { Suspense } from "react";
import { LoadingMark } from "@/components/loading-mark";
import { RecordScreen } from "../../../record/record-screen";
import { openProject } from "../open-project";

export const metadata: Metadata = { title: "New issue" };

export default function NewIssuePage(props: PageProps<"/projects/[slug]/new">) {
  return (
    <main className="shell flex flex-1 flex-col pt-6 pb-24">
      <Suspense fallback={<LoadingMark />}>
        <Content {...props} />
      </Suspense>
    </main>
  );
}

async function Content({ params, searchParams }: PageProps<"/projects/[slug]/new">) {
  const [{ project }, { area }] = await Promise.all([openProject(params, "/new"), searchParams]);
  const areaId = project.areas.find(({ id }) => id === area)?.id ?? project.areas[0].id;
  return <RecordScreen key={`${project.slug} ${areaId}`} target={{ project, areaId }} />;
}
