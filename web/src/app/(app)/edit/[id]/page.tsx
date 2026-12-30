import type { Metadata } from "next";
import { Suspense } from "react";
import { LoadingMark } from "@/components/loading-mark";
import { LocalVideo } from "./local-video";

export const metadata: Metadata = { title: "Recording" };

export default function EditPage({ params }: PageProps<"/edit/[id]">) {
  return (
    <main className="mx-auto w-full max-w-[1200px] flex-1 px-5 pt-6 pb-16 sm:px-8">
      <Suspense fallback={<LoadingMark />}>
        <Content params={params} />
      </Suspense>
    </main>
  );
}

async function Content({ params }: Pick<PageProps<"/edit/[id]">, "params">) {
  const { id } = await params;
  return <LocalVideo key={id} id={id} />;
}
