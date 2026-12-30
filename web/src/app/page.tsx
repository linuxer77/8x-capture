import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { Compare } from "@/components/landing/compare";
import { Hero } from "@/components/landing/hero";
import { LinkButton } from "@/components/link-button";
import { SiteHeader } from "@/components/site-header";
import { Unfinished } from "@/components/unfinished";

const wide = "mx-auto w-[min(1200px,100%-2*var(--side))]";
const gap = "mt-24 sm:mt-40";

export default function Home() {
  return (
    <div className="flex-1 overflow-x-clip [--side:clamp(20px,4vw,56px)]">
      <SiteHeader />
      <main>
        <div className="mx-auto max-w-[440px] px-(--side)">
          <Unfinished />
        </div>
        <Hero />

        <section className={`${wide} ${gap} grid items-center gap-10 lg:grid-cols-[1fr_1.15fr] lg:gap-20`}>
          <Words title="Point at it when you see it." rest="Everyone who watches can jump to that second.">
            A small window opens while you record. Draw on the picture with a pen, an arrow or a box, and mark a bug, a
            change or a decision.
          </Words>
          <Image
            src="/demo/record.webp"
            alt="The recording window at 00:14: a red arrow drawn to the message of a failed export, the drawing tools, and a Bug bookmark that was just saved"
            width={1200}
            height={946}
            unoptimized
            className="w-full max-w-[600px] justify-self-center rounded-video ring-1 ring-line-strong"
          />
        </section>

        <section className={`${wide} ${gap}`}>
          <Words title="Your recording stays whole." rest="The copy you share only has what you left in.">
            Hiding and trimming happen in your browser, before anything is sent. Hidden parts are changed in every
            frame of the shared file.
          </Words>
          <Compare />
        </section>

        <section className={`${wide} ${gap} grid items-center gap-12 lg:grid-cols-[1.15fr_1fr] lg:gap-20`}>
          <Words title="Send a link." rest="They can watch and answer without an account.">
            Comments and reactions stay at the second they’re about. A link can ask for a password, or stop working
            after an hour, a day or a week.
          </Words>
          <Image
            src="/demo/phone.webp"
            alt="The shared video on a phone, with the emails blurred and a comment from Sam at 00:15"
            width={780}
            height={2020}
            unoptimized
            className="w-full max-w-[340px] justify-self-center rounded-[36px] ring-1 ring-line-strong"
          />
        </section>

        <section className={`${wide} ${gap} grid items-start gap-12 lg:grid-cols-[1fr_1.4fr] lg:gap-20`}>
          <Words title="Hand it over." rest="What you said becomes a plan to build from.">
            Every step links back to its moment in the video. What wasn’t said is listed as a question, not guessed.
            Copy it as Markdown for an issue or a coding agent.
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

        <section className={`${wide} ${gap}`}>
          <video
            controls
            muted
            playsInline
            preload="none"
            poster="/demo/film.webp"
            src="/demo/film.mp4"
            aria-label="A silent 14-second film. Two pieces of glass meet, and the light between them opens into a recording. An email column and an API key are covered, then the light closes."
            className="aspect-video w-full rounded-[clamp(10px,2vw,28px)] bg-canvas"
          />
        </section>

        <section className={`${wide} ${gap}`}>
          <h2 className={heading}>What leaves your computer</h2>
          <dl className="mt-11 border-t border-line-strong">
            <Row term="Never">The original recording, and everything you trimmed or hid.</Row>
            <Row term="When you press Share">
              The finished copy, its title and your bookmarks. They’re stored in Mumbai, and deleted when you delete the
              video.
            </Row>
            <Row term="When you ask for a transcript">The sound of the shared copy goes to Groq, which writes it down.</Row>
            <Row term="When you ask for a plan">
              The transcript, title and bookmarks go to DeepSeek through OpenDesign. You see exactly what first.
            </Row>
          </dl>
        </section>

        <section className={`${wide} ${gap} grid gap-8 lg:grid-cols-[1fr_1.4fr] lg:gap-16`}>
          <h2 className={heading}>What to know first</h2>
          <div>
            <Question title="Is the hidden part really gone?" open>
              From the shared copy, yes: the picture is made again without it. For a password or a key, choose the black
              box instead of the blur. Your original still has everything, so share the link and not the original.
            </Question>
            <Question title="Will it find private details for me?">
              No. You choose what to hide, so watch the whole recording before you share it. A box stays where you put
              it when the page underneath scrolls, and it doesn’t hide what you say.
            </Question>
            <Question title="What happens if my browser crashes?">
              Your recording is saved in this browser every second. Open this site again in the same browser to recover
              it. Clearing the browser’s data deletes it, so download or share what you want to keep.
            </Question>
            <Question title="Can the video be downloaded?">
              By you, always, even without an account. The people you send it to only can if you turn that on. Anyone who
              can watch it could still record their own screen.
            </Question>
            <Question title="What are the limits?">
              A recording can be 30 minutes long. Each month you can make transcripts of 60 minutes of video, and 10
              plans.
            </Question>
            <Question title="Which browsers work?">
              To record: Chrome, Edge or Firefox on a computer. Firefox can’t record a single tab, or the computer’s
              sound. Shared videos also play on phones.
            </Question>
          </div>
        </section>

        <section className={`${wide} ${gap} text-center`}>
          <h2 className={`${heading} mx-auto`}>Your next bug report can be a link.</h2>
          <LinkButton href="/record" variant="primary" className="mt-8 h-12 px-6 text-[1.0625rem] pointer-coarse:h-12">
            Start recording
          </LinkButton>
        </section>
      </main>
      <footer className="mt-24 flex items-center justify-between gap-6 border-t border-line px-(--side) py-6 text-small font-normal text-text-2 sm:mt-40">
        <Image src="/logo.svg" alt="8x Capture" width={144} height={31} unoptimized />
        <Link href="/status" className="text-link flex min-h-11 items-center">
          See what’s running
        </Link>
      </footer>
    </div>
  );
}

const heading = "max-w-[20ch] text-[clamp(2rem,4vw,3.25rem)] leading-[1.06] font-semibold tracking-[-0.03em]";

function Words({ title, rest, children }: { title: string; rest: string; children: ReactNode }) {
  return (
    <div>
      <h2 className={heading}>
        {title} <span className="text-text-2">{rest}</span>
      </h2>
      <p className="mt-6 max-w-[52ch] text-[1.1875rem] leading-[1.875rem] text-text-2">{children}</p>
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
