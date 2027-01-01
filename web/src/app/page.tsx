import Image from "next/image";
import type { ReactNode } from "react";
import { Demo } from "@/components/landing/demo";
import { Hero } from "@/components/landing/hero";
import { Spectrum } from "@/components/landing/spectrum";
import { TryIt } from "@/components/landing/try-it";
import { SiteHeader } from "@/components/site-header";
import { Unfinished } from "@/components/unfinished";

const wide = "mx-auto w-[min(1320px,100%-2*var(--side))]";
const heading = "text-[clamp(1.875rem,3.4vw,3rem)] leading-[1.1] font-semibold tracking-[-0.018em] text-balance";

export default function Home() {
  return (
    <div className="flex-1 overflow-x-clip [--side:clamp(20px,4vw,56px)]">
      <SiteHeader home />
      <main>
        <div className="mx-auto max-w-[440px] px-(--side)">
          <Unfinished />
        </div>
        <Hero />

        <div id="how" className={`${wide} mt-24 grid gap-24 sm:mt-36 sm:gap-36`}>
          <Tool
            title="Hide what’s private"
            demo={
              <Demo
                src="find"
                label="The editor finds the names, emails and keys in a recording and covers them. One is switched back on."
              />
            }
          >
            Names, emails and keys are found and covered on your own computer.
          </Tool>
          <Tool
            title="Hand it to someone"
            demo={
              <Demo
                src="assign"
                label="A recording is opened from a project’s list of issues, and given to a teammate called Sam."
              />
            }
          >
            The recording becomes an issue, with the video on top and one person to fix it.
          </Tool>
          <Tool
            title="Watch the fix"
            demo={
              <Demo
                src="fix"
                label="Sam records the export working, which completes the issue. The person who reported it watches the fix."
              />
            }
          >
            They record it working, and that completes the issue.
          </Tool>
          <div className="grid gap-x-8 gap-y-24 lg:grid-cols-2">
            <Tool
              small
              title="Copy text from the video"
              demo={
                <Demo
                  src="copy"
                  label="Someone pauses a shared video, taps the error in the picture, and pastes it into a comment."
                />
              }
            >
              Tap the error in the picture and paste it anywhere.
            </Tool>
            <Tool
              small
              title="Ask instead of rewatching"
              demo={
                <Demo
                  src="ask"
                  label="A question about the video gets an answer with the times it’s about. A click on one goes there."
                />
              }
            >
              Ask what broke, and go to the second it happened.
            </Tool>
          </div>
        </div>

        <section id="try" className={`${wide} mt-24 sm:mt-36`}>
          <h2 className={heading}>Try it here</h2>
          <p className="mt-3 mb-8 max-w-[62ch] text-[1.125rem] leading-[1.7rem] text-text-2">
            This is the real editor. Hide the emails, cut the start, or let it find what’s private.
          </p>
          <TryIt />
        </section>

        <Spectrum />
      </main>
      <footer className={`${wide} flex items-center justify-between gap-6 border-t border-line py-7 text-small text-text-2`}>
        <Image src="/logo.svg" alt="8x Capture" width={144} height={31} unoptimized />
        <p>Chrome, Edge and Firefox on a computer</p>
      </footer>
    </div>
  );
}

type ToolProps = { title: string; demo: ReactNode; children: ReactNode; small?: boolean };

function Tool({ title, demo, children, small }: ToolProps) {
  return (
    <section>
      <div className={small ? "mb-6 grid gap-2" : "mb-8 grid gap-3"}>
        <h2 className={small ? "text-[1.625rem] leading-[1.2] font-semibold tracking-[-0.015em]" : heading}>{title}</h2>
        <p className="max-w-[62ch] text-[1.125rem] leading-[1.7rem] text-text-2">{children}</p>
      </div>
      {demo}
    </section>
  );
}
