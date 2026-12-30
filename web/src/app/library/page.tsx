import type { Metadata } from "next";
import { Suspense } from "react";
import { LoadingMark } from "@/components/loading-mark";
import { SiteHeader } from "@/components/site-header";
import { StartRecording } from "@/components/start-recording";
import { getVideos } from "@/lib/server-api";
import { Library, type Shared } from "./library";

export const metadata: Metadata = { title: "Recordings" };

export default function LibraryPage({ searchParams }: PageProps<"/library">) {
  return (
    <>
      <SiteHeader current="recordings" wide />
      <main className="mx-auto w-full max-w-[1440px] flex-1 px-5 pt-6 pb-24 sm:px-10 sm:pt-10">
        <div className="mb-10 flex min-h-11 flex-wrap items-center justify-between gap-x-6 gap-y-3 sm:mb-14">
          <h1 className="page-title">Recordings</h1>
          <StartRecording />
        </div>
        <Suspense fallback={<LoadingMark />}>
          <Content searchParams={searchParams} />
        </Suspense>
      </main>
    </>
  );
}

async function Content({ searchParams }: Pick<PageProps<"/library">, "searchParams">) {
  const { before } = await searchParams;
  const cursor = typeof before === "string" && /^[0-9a-f-]{36}$/.test(before) ? before : undefined;
  return <Library shared={await load(cursor)} />;
}

async function load(cursor?: string): Promise<Shared> {
  try {
    const page = await getVideos(cursor);
    if (!page) return { state: "signed-out" };
    return { state: "loaded", videos: page.videos, next: page.next ?? undefined, older: !!cursor };
  } catch {
    return { state: "failed" };
  }
}
