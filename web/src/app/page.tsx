import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { Compare } from "@/components/landing/compare";
import { Hero } from "@/components/landing/hero";
import { PrismLight } from "@/components/prism-light";
import { SiteHeader } from "@/components/site-header";
import { StartRecording } from "@/components/start-recording";
import { Unfinished } from "@/components/unfinished";

const wide = "mx-auto w-[min(1200px,100%-2*var(--side))]";
const gap = "mt-24 sm:mt-40";

export default function Home() {
  return (
    <div className="flex-1 overflow-x-clip [--side:clamp(20px,4vw,56px)]">
      <SiteHeader home />
      <main>
        <div className="mx-auto max-w-[440px] px-(--side)">
          <Unfinished />
        </div>
        <Hero />

        <section id="how" className={`${wide} ${gap} grid items-center gap-10 lg:grid-cols-[1fr_1.15fr] lg:gap-20`}>
          <Words title="Point at the bug." rest="Mark the moment.">
            Draw on the picture while you record, and mark a bug, change or decision.
          </Words>
          <div className="relative w-full max-w-[600px] justify-self-center">
            <PrismLight kind="pool" className="prism-drift -inset-x-[45%] -inset-y-[40%] opacity-70" />
            <div className="prism-rim overflow-hidden rounded-video">
              <Image
                src="/demo/record.webp"
                alt="The recording window at 00:14: a red arrow drawn to the message of a failed export, above one row of controls and drawing tools"
                width={1200}
                height={753}
                unoptimized
                className="w-full"
              />
            </div>
          </div>
        </section>

        <section className={`${wide} ${gap} grid items-center gap-10 lg:grid-cols-[1.4fr_1fr] lg:gap-20`}>
          <div className="relative w-full lg:order-first max-lg:order-last">
            <PrismLight kind="fan" className="prism-drift -inset-x-[40%] -inset-y-[30%] opacity-60" />
            <div className="prism-rim overflow-hidden rounded-video">
              <Image
                src="/demo/screen.webp"
                alt="A paused video of a checkout page. A search for TypeError found one match at 00:03, outlined in the picture, where it can be selected and copied"
                width={1560}
                height={1472}
                unoptimized
                className="w-full"
              />
            </div>
          </div>
          <div>
            <Words title="Say nothing." rest="It reads the screen.">
              Search for any text that was shown, and copy it right off the picture.
            </Words>
            <dl className="mt-8 border-t border-line-strong">
              <Point term="Find the error">Type TypeError and land on the second it appeared.</Point>
              <Point term="Skip the talking">A silent recording still becomes a handoff.</Point>
              <Point term="Keep secrets out">Only the finished copy is read, so hidden text isn’t in it.</Point>
            </dl>
          </div>
        </section>

        <section className={`${wide} ${gap}`}>
          <Words title="Keep the original." rest="Share a clean copy.">
            Hide things as you record, or turn off “Share when I stop” and edit first.
          </Words>
          <div className="relative">
            <PrismLight kind="beam" className="prism-drift -inset-x-[14%] -top-[34%] h-[90%] opacity-60" />
            <Compare />
          </div>
        </section>

        <section className={`${wide} ${gap} grid items-center gap-12 lg:grid-cols-[1.15fr_1fr] lg:gap-20`}>
          <Words title="Send a link." rest="Get answers back.">
            Anyone can watch and comment without an account. Add a password or expiry.
          </Words>
          <div className="relative w-full max-w-[340px] justify-self-center">
            <PrismLight kind="fan" className="prism-drift -inset-x-[130%] inset-y-[4%] opacity-70" />
            <div className="prism-rim overflow-hidden rounded-[36px]">
              <Image
                src="/demo/phone.webp"
                alt="The shared video on a phone, with the emails blurred, the key covered and a comment from Sam at 00:15"
                width={780}
                height={1840}
                unoptimized
                className="w-full"
              />
            </div>
          </div>
        </section>

        <section className={`${wide} ${gap} grid items-start gap-12 lg:grid-cols-[1fr_1.4fr] lg:gap-20`}>
          <Words title="Say it once." rest="Hand over a plan.">
            What you said becomes steps linked to the video, ready to copy.
          </Words>
          <picture>
            <source media="(max-width: 640px)" srcSet="/demo/plan-phone.webp" />
            <img
              src="/demo/plan.webp"
              alt="A plan with one step, fix Export all so it includes every customer, links to its moments, and checks for when it’s done"
              loading="lazy"
              className="w-full"
            />
          </picture>
        </section>

        <section id="privacy" className={`${wide} ${gap} relative`}>
          <PrismLight
            kind="fan"
            className="prism-drift -top-[45%] -right-[30%] h-[110%] w-[95%] -scale-x-100 opacity-20"
          />
          <h2 className={heading}>What leaves your computer</h2>
          <dl className="mt-11 border-t border-line-strong">
            <Row term="Never">The original recording, and everything you trimmed or hid.</Row>
            <Row term="When you share">
              The finished copy, its title, bookmarks and the text on screen, stored in Mumbai until it expires or you delete it. By default, sent when you stop.
            </Row>
            <Row term="For the transcript">
              The sound of the shared copy goes to Deepgram, which writes it down and doesn’t keep it.
            </Row>
            <Row term="For the handoff plan">
              The title, transcript, bookmarks and text on screen go to DeepSeek through OpenDesign. Never the video.
            </Row>
            <Row term="For Ask AI">
              The question goes to DeepSeek the same way, with the same text. We don’t keep the answer.
            </Row>
          </dl>
        </section>

        <section id="questions" className={`${wide} ${gap} grid gap-8 lg:grid-cols-[1fr_1.4fr] lg:gap-16`}>
          <h2 className={heading}>What to know first</h2>
          <div>
            <Question title="Is the hidden part really gone?" open>
              Yes, the shared copy is made again without it. For passwords and keys, use the solid box instead of the
              blur.
            </Question>
            <Question title="Can I hide something while I’m recording?">
              Yes. Pick Hide in the recording controls and drag over it. It’s covered in the shared copy from that
              moment on. Pause first if it shouldn’t be seen at all.
            </Question>
            <Question title="Will it find private details for me?">
              Yes, on your own computer: emails, keys, passwords and names. It can miss some, so check before you share.
            </Question>
            <Question title="What happens if my browser crashes?">
              It’s saved every second. Open this site in the same browser to recover it, unless you cleared the
              browser’s data.
            </Question>
            <Question title="Can the video be downloaded?">
              By you, always, even without an account. By viewers, only if you turn that on.
            </Question>
            <Question title="What are the limits?">
              30 minutes for each recording, and 25 shared videos or 2 GB in total. Each month, transcripts for 60 minutes of video, and 10 plans.
            </Question>
            <Question title="Which browsers work?">
              Record in Chrome, Edge or Firefox on a computer. Firefox can’t record a single tab or the computer’s
              sound.
            </Question>
          </div>
        </section>

        <section className={`${wide} ${gap} relative py-16 text-center`}>
          <PrismLight kind="pool" className="prism-drift -inset-x-[12%] -inset-y-[70%] opacity-55" />
          <h2 className={`${heading} mx-auto`}>Your next bug report can be a link.</h2>
          <div className="mt-8">
            <StartRecording className="h-12 px-6 text-[1.0625rem] pointer-coarse:h-12" />
          </div>
        </section>
      </main>
      <footer className="mt-24 border-t border-line text-small font-normal text-text-2 sm:mt-40">
        <div className={`${wide} flex items-center justify-between gap-6 py-6`}>
          <Image src="/logo.svg" alt="8x Capture" width={144} height={31} unoptimized />
          <Link href="/status" className="text-link flex min-h-11 items-center">
            See what’s running
          </Link>
        </div>
      </footer>
    </div>
  );
}

const heading = "max-w-[20ch] text-[clamp(2rem,4vw,3.25rem)] leading-[1.06] font-semibold tracking-[-0.03em]";

function Words({ title, rest, children }: { title: string; rest: string; children: ReactNode }) {
  return (
    <div>
      <h2 className={heading}>
        {title} <span className="block text-text-2">{rest}</span>
      </h2>
      <p className="mt-6 max-w-[52ch] text-[1.1875rem] leading-[1.875rem] text-text-2">{children}</p>
    </div>
  );
}

function Point({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="border-b border-line py-4">
      <dt className="font-medium">{term}</dt>
      <dd className="mt-1 text-text-2">{children}</dd>
    </div>
  );
}

function Row({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="grid gap-x-16 gap-y-1 border-b border-line-strong py-5 text-[1.0625rem] leading-[1.6] lg:grid-cols-[1fr_1.4fr]">
      <dt className="font-semibold">{term}</dt>
      <dd className="max-w-[62ch] text-text-2">{children}</dd>
    </div>
  );
}

function Question({ title, open, children }: { title: string; open?: boolean; children: ReactNode }) {
  return (
    <details open={open} className="group border-t border-line-strong last:border-b">
      <summary className="flex cursor-pointer list-none justify-between gap-6 py-5 text-[1.125rem] font-semibold [&::-webkit-details-marker]:hidden">
        {title}
        <span aria-hidden className="text-2xl leading-none font-normal text-text-2">
          <span className="group-open:hidden">+</span>
          <span className="hidden group-open:inline">−</span>
        </span>
      </summary>
      <p className="max-w-[62ch] pr-10 pb-6 text-[1.0625rem] leading-[1.6] text-text-2">{children}</p>
    </details>
  );
}
