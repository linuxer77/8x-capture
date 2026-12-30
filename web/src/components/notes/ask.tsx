"use client";

import { usePathname } from "next/navigation";
import { Sparkles } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Blank } from "@/components/blank";
import { Button } from "@/components/button";
import { LinkButton } from "@/components/link-button";
import { api, NO_CONNECTION } from "@/lib/api";
import { withNext } from "@/lib/next-path";
import { Moment } from "./moment";
import { area } from "./transcript";

const STARTERS = ["What is this video about?", "What went wrong, and when?", "What should change?"];

type Exchange = { question: string; answer: string; moments: number[] };
type AskProps = { shareId: string; signedIn: boolean; onSeek: (ms: number) => void };

/** Questions about the video. They're only kept on this page. */
export function Ask({ shareId, signedIn, onSeek }: AskProps) {
  const pathname = usePathname();
  const [before, setBefore] = useState<Exchange[]>([]);
  const [question, setQuestion] = useState("");
  const [asking, setAsking] = useState<string>();
  const [problem, setProblem] = useState<string>();

  const talk = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // To the start of the newest answer, which may be longer than the box.
    const newest = talk.current?.lastElementChild;
    if (newest instanceof HTMLElement) talk.current?.scrollTo({ top: newest.offsetTop });
  }, [before, asking]);

  async function ask(asked: string) {
    if (!asked || asking) return;
    setProblem(undefined);
    setAsking(asked);
    const { data, error } = await api
      .POST("/v1/share/{share_id}/ask", {
        params: { path: { share_id: shareId } },
        body: { question: asked, before: before.slice(-6).map(({ question, answer }) => ({ question, answer })) },
      })
      .catch(() => ({ data: undefined, error: undefined }));
    setAsking(undefined);
    if (data) return setBefore((all) => [...all, { question: asked, ...data }]);
    // Whatever was typed meanwhile wins.
    setQuestion((now) => now || asked);
    setProblem(error?.message ?? NO_CONNECTION);
  }

  function send() {
    if (asking) return;
    setQuestion("");
    void ask(question.trim());
  }

  if (!signedIn) {
    return (
      <Blank
        icon={Sparkles}
        title="Ask about this video"
        action={
          <LinkButton variant="glass" href={withNext("/sign-in", pathname)}>
            Sign in to ask
          </LinkButton>
        }
      >
        What was said, shown or decided. Every answer links to its moments.
      </Blank>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {!before.length && !asking && (
        <div className="-mx-5 -mt-5 flex flex-1 flex-col p-5 lg:min-h-60 lg:overflow-y-auto">
          <Blank
            icon={Sparkles}
            title="Ask about this video"
            action={
              <ul className="grid gap-2">
                {STARTERS.map((starter) => (
                  <li key={starter}>
                    <Button className="w-full" onClick={() => {
                        void ask(starter);
                        // This button is about to go.
                        talk.current?.focus({ preventScroll: true });
                      }}>
                      {starter}
                    </Button>
                  </li>
                ))}
              </ul>
            }
          >
            Every answer links to its moments.
          </Blank>
        </div>
      )}
      <div
        ref={talk}
        tabIndex={-1}
        aria-live="polite"
        className="relative grid content-start gap-6 outline-none not-empty:mb-5 lg:min-h-0 lg:not-empty:min-h-40 lg:overflow-y-auto lg:overscroll-contain lg:not-empty:flex-1"
      >
        {before.map(({ question, answer, moments }, index) => (
          <div key={index}>
            <p className="w-fit rounded-control bg-raised px-3 py-2 font-medium wrap-anywhere">{question}</p>
            <p className="mt-3 whitespace-pre-line wrap-anywhere">{answer}</p>
            {moments.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-2">
                {moments.map((ms) => (
                  <Moment key={ms} ms={ms} onSeek={onSeek} />
                ))}
              </div>
            )}
          </div>
        ))}
        {asking && (
          <div>
            <p className="w-fit rounded-control bg-raised px-3 py-2 font-medium wrap-anywhere">{asking}</p>
            <p className="mt-3 text-text-2">Looking through the video…</p>
          </div>
        )}
      </div>
      <form
        className="shrink-0"
        onSubmit={(event) => {
          event.preventDefault();
          send();
        }}
      >
        <textarea
          rows={2}
          maxLength={500}
          aria-label="Your question"
          placeholder="What should change, and why?"
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              send();
            }
          }}
          className={`${area} py-2`}
        />
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
          <Button type="submit" variant="glass" aria-disabled={!!asking || !question.trim()}>
            Ask
          </Button>
          <p className="min-w-0 flex-1 basis-52 text-small font-normal text-text-2">
            Your question goes to DeepSeek with what was said and shown, never the video. We don’t keep the answers.
          </p>
        </div>
        {problem && (
          <p role="alert" className="mt-3 text-danger">
            {problem}
          </p>
        )}
      </form>
    </div>
  );
}
