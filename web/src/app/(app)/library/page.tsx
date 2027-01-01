import type { Metadata } from "next";
import { Suspense } from "react";
import { LoadingMark } from "@/components/loading-mark";
import { getVideos } from "@/lib/server-api";
import { Library, type Shared } from "./library";

export const metadata: Metadata = { title: "Videos" };

export default function LibraryPage({ searchParams }: PageProps<"/library">) {
  return (
    <main className="shell flex-1 pt-3 pb-24">
      <Suspense fallback={<LoadingMark />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </main>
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
