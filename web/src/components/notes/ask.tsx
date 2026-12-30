"use client";

import { usePathname } from "next/navigation";
import { type FormEvent, useState } from "react";
import { Button } from "@/components/button";
import { LinkButton } from "@/components/link-button";
import { api, NO_CONNECTION } from "@/lib/api";
import { withNext } from "@/lib/next-path";
import { Moment } from "./moment";
import { area } from "./transcript";

type Exchange = { question: string; answer: string; moments: number[] };
type AskProps = { shareId: string; signedIn: boolean; onSeek: (ms: number) => void };

/** Questions about the video. They're only kept on this page. */
export function Ask({ shareId, signedIn, onSeek }: AskProps) {
  const pathname = usePathname();
  const [before, setBefore] = useState<Exchange[]>([]);
  const [question, setQuestion] = useState("");
  const [asking, setAsking] = useState<string>();
  const [problem, setProblem] = useState<string>();

  async function ask(event: FormEvent) {
    event.preventDefault();
    const asked = question.trim();
    if (!asked || asking) return;
    setProblem(undefined);
    setAsking(asked);
    setQuestion("");
    const { data, error } = await api
      .POST("/v1/share/{share_id}/ask", {
        params: { path: { share_id: shareId } },
        body: { question: asked, before: before.slice(-6).map(({ question, answer }) => ({ question, answer })) },
      })
      .catch(() => ({ data: undefined, error: undefined }));
    setAsking(undefined);
    if (data) return setBefore((all) => [...all, { question: asked, ...data }]);
    setQuestion(asked);
    setProblem(error?.message ?? NO_CONNECTION);
  }

  if (!signedIn) {
    return (
      <div className="max-w-[60ch]">
        <p className="text-text-2">Sign in to ask what was said, shown or decided in this video.</p>
        <LinkButton href={withNext("/sign-in", pathname)} className="mt-4">
          Sign in
        </LinkButton>
      </div>
    );
  }

  return (
    <div className="max-w-[70ch]">
      <div aria-live="polite" className="grid gap-6 not-empty:mb-6">
        {before.map(({ question, answer, moments }, index) => (
          <div key={index}>
            <p className="font-medium wrap-anywhere">{question}</p>
            <p className="mt-1.5 whitespace-pre-line wrap-anywhere">{answer}</p>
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
            <p className="font-medium wrap-anywhere">{asking}</p>
            <p className="mt-1.5 text-text-2">Looking through the video…</p>
          </div>
        )}
      </div>
      <form onSubmit={(event) => void ask(event)}>
        <textarea
          rows={2}
          maxLength={500}
          aria-label="Your question"
          placeholder="What should change, and why?"
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) void ask(event);
          }}
          className={`${area} py-2`}
        />
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
          <Button type="submit" aria-disabled={!!asking || !question.trim()}>
            Ask
          </Button>
          <p className="min-w-0 flex-1 basis-60 text-small font-normal text-text-2">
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
