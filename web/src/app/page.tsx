import Link from "next/link";
import { SiteHeader } from "@/components/site-header";

export default function Home() {
  return (
    <>
      <SiteHeader />
      <main className="m-auto w-full max-w-[480px] px-6 py-16">
        <h1 className="text-title-2">Recording isn’t ready yet</h1>
        <p className="mt-3 max-w-[44ch] text-text-2">
          8x Capture is a screen recorder for developers sharing private walkthroughs. It’s being
          built now, and accounts already work.
        </p>
        <p className="mt-6">
          <Link href="/status" className="text-link">
            See what’s running
          </Link>
        </p>
      </main>
    </>
  );
}
