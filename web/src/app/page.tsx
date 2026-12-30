import Link from "next/link";
import { Logo } from "@/components/logo";

export default function Home() {
  return (
    <main className="m-auto w-full max-w-[480px] px-6 py-16">
      <Logo />
      <h1 className="mt-12 text-title-2">Recording isn’t ready yet</h1>
      <p className="mt-3 max-w-[44ch] text-text-2">
        8x Capture is a screen recorder for developers sharing private walkthroughs. It’s being
        built now.
      </p>
      <p className="mt-6">
        <Link
          href="/status"
          className="rounded-small underline decoration-control-line underline-offset-4 hover:decoration-text"
        >
          See what’s running
        </Link>
      </p>
    </main>
  );
}
