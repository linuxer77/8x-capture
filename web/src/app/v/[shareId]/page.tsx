import type { Metadata } from "next";
import { headers } from "next/headers";
import { type ReactNode, Suspense } from "react";
import { Shell } from "@/components/shell";
import { LoadingMark } from "@/components/loading-mark";
import { SiteHeader } from "@/components/site-header";
import { getShared, getUser } from "@/lib/server-api";
import { Locked } from "./locked";
import { SharedView } from "./shared-view";

const HIDDEN: Metadata = { robots: { index: false, follow: false } };

export async function generateMetadata({ params }: PageProps<"/v/[shareId]">): Promise<Metadata> {
  const { shareId } = await params;
  const video = await getShared(shareId).catch(() => null);
  if (!video || video === "locked") return { ...HIDDEN, title: "Video" };
  const sent = await headers();
  const host = sent.get("x-forwarded-host") ?? sent.get("host");
  const scheme = sent.get("x-forwarded-proto") ?? "http";
  return {
    ...HIDDEN,
    metadataBase: new URL(`${scheme}://${host}`),
    title: video.title,
    description: `A video by ${video.owner_name}`,
    openGraph: {
      type: "video.other",
      title: video.title,
      description: `A video by ${video.owner_name}`,
      siteName: "8x Capture",
      images: video.has_poster ? [`/api/v1/share/${shareId}/poster`] : undefined,
    },
    twitter: { card: "summary_large_image" },
  };
}

export default function SharePage(props: PageProps<"/v/[shareId]">) {
  return (
    <Suspense fallback={<LoadingMark />}>
      <Around>
        <main data-inside className="mx-auto w-full max-w-[100rem] flex-1 px-4 pb-16 sm:px-6 sm:pt-2">
          <Suspense fallback={<LoadingMark />}>
            <Content {...props} />
          </Suspense>
        </main>
      </Around>
    </Suspense>
  );
}

/** Inside, it's one more page. For everyone else there's only the way in. */
async function Around({ children }: { children: ReactNode }) {
  const user = await getUser().catch(() => null);
  if (user) return <Shell wide>{children}</Shell>;
  return (
    <>
      <SiteHeader />
      {children}
    </>
  );
}

async function Content({ params, searchParams }: PageProps<"/v/[shareId]">) {
  const [{ shareId }, { t }] = await Promise.all([params, searchParams]);
  const [video, user] = await Promise.all([getShared(shareId), getUser()]);
  if (!video) {
    return (
      <div className="mx-auto mt-[20dvh] max-w-[27.5rem]">
        <h1 className="text-title-2">This video isn’t available</h1>
        <p className="mt-3 text-text-2">
          The link may be wrong, or the owner may have removed it, made it private or set it to expire.
        </p>
      </div>
    );
  }
  if (video === "locked") return <Locked shareId={shareId} />;
  const seconds = typeof t === "string" ? Number.parseFloat(t) : 0;
  return <SharedView key={shareId} signedIn={!!user} shareId={shareId} video={video} startAt={seconds > 0 ? seconds : 0} />;
}
