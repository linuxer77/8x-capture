import Image from "next/image";
import Link from "next/link";
import { LinkButton } from "@/components/link-button";
import { SiteHeader } from "@/components/site-header";
import { Unfinished } from "@/components/unfinished";

export default function Home() {
  return (
    <>
      <SiteHeader />
      <main className="flex flex-1 flex-col items-center px-6 pt-8 text-center sm:pt-14">
        <div className="w-full max-w-[440px] text-left">
          <Unfinished />
        </div>
        <h1 className="text-[clamp(2.5rem,6vw,5rem)] leading-none font-semibold tracking-[-0.04em]">
          Show the bug. <br />
          Keep the rest private.
        </h1>
        <p className="mt-6 max-w-[44ch] text-[1.1875rem] leading-[1.875rem] text-text-2">
          Record your screen in the browser. The recording stays on your computer.
        </p>
        <LinkButton href="/record" variant="primary" className="mt-8 h-12 px-6 pointer-coarse:h-12">
          Start recording
        </LinkButton>
        <Image
          src="/glass-x.webp"
          alt=""
          width={1672}
          height={941}
          priority
          unoptimized
          className="mt-2 w-full max-w-[880px] mix-blend-lighten"
        />
        <footer className="mt-auto pb-8 text-small text-text-2">
          <Link href="/status" className="text-link">
            See what’s running
          </Link>
        </footer>
      </main>
    </>
  );
}
