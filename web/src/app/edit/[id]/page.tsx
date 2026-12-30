import type { Metadata } from "next";
import { Suspense } from "react";
import { LoadingMark } from "@/components/loading-mark";
import { SiteHeader } from "@/components/site-header";
import { LocalVideo } from "./local-video";

export const metadata: Metadata = { title: "Recording" };

export default function EditPage({ params }: PageProps<"/edit/[id]">) {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-[1200px] flex-1 px-6 pt-4 pb-16">
        <Suspense fallback={<LoadingMark />}>
          <Content params={params} />
        </Suspense>
      </main>
    </>
  );
}

async function Content({ params }: Pick<PageProps<"/edit/[id]">, "params">) {
  const { id } = await params;
  return <LocalVideo key={id} id={id} />;
}
