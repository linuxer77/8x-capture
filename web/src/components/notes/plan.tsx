"use client";

import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@ui-sdk/react/dialog";
import { ListChecksIcon, TrashIcon } from "@phosphor-icons/react/ssr";
import { type ReactNode, useState } from "react";
import { Blank } from "@/components/blank";
import { BookmarkMark, bookmarkLabels } from "@/components/bookmark-mark";
import { Button } from "@/components/button";
import { Confirm } from "@/components/confirm";
import { api, type Bookmark, type Notes, type Plan as PlanBody, type ScreenLine } from "@/lib/api";
import { clock } from "@/lib/format";
import { toMarkdown } from "@/lib/notes/text";
import { told } from "@/lib/screen/text";
import { MarkdownButtons } from "./markdown-buttons";
import { Moment } from "./moment";
import { area } from "./transcript";

type PlanProps = {
  /** Only for the owner. */
  videoId?: string;
  shareId: string;
  title: string;
  notes: Notes;
  bookmarks: Bookmark[];
  /** The text on screen. */
  screen: ScreenLine[];
  onSeek: (ms: number) => void;
  onChanged: () => Promise<void>;
};

export function Plan(props: PlanProps) {
  const { videoId, notes, bookmarks, onChanged } = props;
  const [problem, setProblem] = useState<string>();
  const { plan: status, plan_body: plan } = notes;

  async function start() {
    if (!videoId) return;
    setProblem(undefined);
    const { response, error } = await api
      .POST("/v1/videos/{id}/plan", { params: { path: { id: videoId } } })
      .catch(() => ({ response: undefined, error: undefined }));
    if (!response?.ok) setProblem(error?.message ?? "The plan couldn’t be started. Try again.");
    await onChanged();
  }

  const ask = (label: string) => <Ask {...props} label={label} onSend={() => void start()} />;
  if (status === "ready" && plan) return <Ready {...props} plan={plan} again={ask("Create again")} />;
  if (status === "working") {
    return <p role="status">DeepSeek is writing the plan. You can leave this page.</p>;
  }
  const enough = notes.lines.length > 0 || !!notes.screen_lines || bookmarks.some(({ note }) => note);
  return (
    <Blank
      icon={ListChecksIcon}
      title={
        status === "refused"
          ? "DeepSeek declined to write a plan"
          : status === "failed"
            ? "The plan couldn’t be made"
            : "Turn this into steps"
      }
      action={enough && ask(status ? "Try again" : "Create a plan")}
    >
      <p>
        {status
          ? "The video is fine, and this didn’t count towards your monthly limit."
          : "For another developer or a coding agent. Every step links to its moment, and anything unclear becomes a question."}
      </p>
      {!enough && (
        <p className="mt-3 text-text">It needs a transcript, the text on screen, or bookmarks with notes first.</p>
      )}
      {problem && (
        <p role="alert" className="mt-3 text-danger">
          {problem}
        </p>
      )}
    </Blank>
  );
}

/** Shows exactly what will be sent, before anything is. */
function Ask({ title, notes, bookmarks, screen, label, onSend }: PlanProps & { label: string; onSend: () => void }) {
  const moments = [
    ...notes.lines.map(({ start_ms, text }) => ({ at: start_ms, what: text as ReactNode })),
    ...told(screen).map(({ at, text }) => ({
      at,
      what: (
        <span className="whitespace-pre-line text-text-2">
          <span className="text-text">On screen:</span> {text}
        </span>
      ),
    })),
    ...bookmarks.map(({ at_ms, label, note }) => ({
      at: at_ms,
      what: (
        <span className="inline-flex items-start gap-2">
          <span className="grid h-lh place-items-center">
            <BookmarkMark label={label} size={16} />
          </span>
          {bookmarkLabels[label]}
          {note && `: ${note}`}
        </span>
      ),
    })),
  ].sort((a, b) => a.at - b.at);
  return (
    <Dialog>
      <DialogTrigger render={<Button />}>{label}</DialogTrigger>
      <DialogBackdrop className="fixed inset-0 z-20 bg-black/70 transition-opacity duration-(--dur-base) data-ending-style:opacity-0 data-starting-style:opacity-0" />
      <DialogContent className="popup fixed top-1/2 left-1/2 z-30 flex max-h-[min(40rem,calc(100dvh-2rem))] w-[min(35rem,calc(100vw-2rem))] -translate-1/2 flex-col rounded-panel bg-surface p-6 shadow-[0_16px_48px_rgb(0_0_0/0.6)] ring-1 ring-line-strong outline-none">
        <DialogTitle className="text-title-3">Send this to DeepSeek?</DialogTitle>
        <DialogDescription className="mt-2 text-text-2">
          DeepSeek is an AI. We reach it through OpenDesign, which says it doesn’t store what it’s sent. Only the
          text below is sent, never the video. Everyone who can watch the video will see the plan.
        </DialogDescription>
        <div
          tabIndex={0}
          role="region"
          aria-label="What will be sent"
          className="mt-4 min-h-0 flex-1 overflow-y-auto rounded-control bg-canvas p-3 text-small font-normal ring-1 ring-line"
        >
          <p className="font-medium wrap-anywhere">{title}</p>
          <ul className="mt-2 grid gap-1.5">
            {moments.map(({ at, what }, index) => (
              <li key={index} className="flex gap-3">
                <span className="font-mono text-text-2 tabular-nums">{clock(at)}</span>
                <span className="min-w-0 wrap-anywhere">{what}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="mt-6 flex justify-end gap-3">
          <DialogClose render={<Button />}>Cancel</DialogClose>
          <DialogClose render={<Button variant="primary" />} onClick={onSend}>
            Send and create plan
          </DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Ready(props: PlanProps & { plan: PlanBody; again: ReactNode }) {
  const { videoId, shareId, title, plan, again, onSeek, onChanged } = props;
  const [editing, setEditing] = useState(false);

  if (editing && videoId) {
    return (
      <Edit
        videoId={videoId}
        plan={plan}
        onDone={async (saved) => {
          if (saved) await onChanged();
          setEditing(false);
        }}
      />
    );
  }

  async function remove() {
    if (!videoId) return;
    const { error } = await api.DELETE("/v1/videos/{id}/plan", { params: { path: { id: videoId } } });
    if (error) return error.message;
    await onChanged();
  }

  return (
    <article className="max-w-[70ch]">
      <PlanText plan={plan} onSeek={onSeek} />
      <div className="mt-8 flex flex-wrap gap-3">
        <MarkdownButtons
          name={`${title} handoff`}
          write={() => toMarkdown(title, plan, `${location.origin}/v/${shareId}`)}
        />
        {videoId && (
          <>
            <Button onClick={() => setEditing(true)}>Edit</Button>
            {again}
            <Confirm action="Remove" label="Remove plan" title="Remove the plan?" onConfirm={remove}>
              Your changes to it are lost too.
            </Confirm>
          </>
        )}
      </div>
      <p className="mt-4 text-small font-normal text-text-2">Written by AI from what was said and shown. Check it before you build.</p>
    </article>
  );
}

/** What to do, and where in the video to see why. */
export function PlanText({ plan, onSeek }: { plan: PlanBody; onSeek: (ms: number) => void }) {
  return (
    <>
      <p className="text-title-3 wrap-anywhere">{plan.goal}</p>
      {plan.steps.length > 0 && (
        <ol className="mt-6 grid gap-6">
          {plan.steps.map((step, index) => (
            <li key={index} className="grid grid-cols-[1.75rem_minmax(0,1fr)]">
              <span className="font-mono text-small leading-6 text-text-2">{index + 1}</span>
              <div>
                <h3 className="text-title-3 wrap-anywhere">{step.title}</h3>
                {step.detail && (
                  <p className="mt-1 whitespace-pre-line text-text-2 wrap-anywhere">{step.detail}</p>
                )}
                <div className="mt-2 flex flex-wrap gap-2">
                  {step.evidence.map((ms) => (
                    <Moment key={ms} ms={ms} onSeek={onSeek} />
                  ))}
                </div>
              </div>
            </li>
          ))}
        </ol>
      )}
      <List heading="Done when" items={plan.acceptance_checks} />
      <List heading="Open questions" items={plan.open_questions} />
    </>
  );
}

function List({ heading, items }: { heading: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <section className="mt-8">
      <h3 className="text-title-3">{heading}</h3>
      <ul className="mt-2 list-disc space-y-1.5 pl-5 text-text-2 marker:text-control-line">
        {items.map((item, index) => (
          <li key={index} className="wrap-anywhere">
            {item}
          </li>
        ))}
      </ul>
    </section>
  );
}

const inLines = (text: string) =>
  text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

type EditProps = { videoId: string; plan: PlanBody; onDone: (saved: boolean) => Promise<void> };

function Edit({ videoId, plan, onDone }: EditProps) {
  const [goal, setGoal] = useState(plan.goal);
  const [steps, setSteps] = useState(() => plan.steps.map((step, key) => ({ ...step, key })));
  const [checks, setChecks] = useState(plan.acceptance_checks.join("\n"));
  const [questions, setQuestions] = useState(plan.open_questions.join("\n"));
  const [problem, setProblem] = useState<string>();
  const change = (key: number, next: Partial<PlanBody["steps"][number]>) =>
    setSteps(steps.map((step) => (step.key === key ? { ...step, ...next } : step)));

  async function save() {
    const body: PlanBody = {
      goal: goal.trim(),
      steps: steps
        .filter(({ title, detail }) => title.trim() || detail.trim())
        .map(({ title, detail, evidence }) => ({ title: title.trim(), detail: detail.trim(), evidence })),
      acceptance_checks: inLines(checks),
      open_questions: inLines(questions),
    };
    const { response, error } = await api
      .PUT("/v1/videos/{id}/plan", { params: { path: { id: videoId } }, body })
      .catch(() => ({ response: undefined, error: undefined }));
    if (response?.ok) await onDone(true);
    else setProblem(error?.message ?? "The plan couldn’t be saved. Your changes are still here. Try again.");
  }

  return (
    <form
      className="grid max-w-[70ch] gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <Field label="Goal" value={goal} onChange={setGoal} rows={2} />
      {steps.map((step, index) => (
        <fieldset key={step.key} className="grid gap-3">
          <legend className="sr-only">Step {index + 1}</legend>
          <Field label={`Step ${index + 1}`} value={step.title} onChange={(title) => change(step.key, { title })} rows={1} />
          <Field label="Details" value={step.detail} onChange={(detail) => change(step.key, { detail })} rows={3} />
          <Button
            className="justify-self-start"
            onClick={() => setSteps(steps.filter(({ key }) => key !== step.key))}
          >
            <TrashIcon aria-hidden size={16} />
            Remove step {index + 1}
          </Button>
        </fieldset>
      ))}
      <Field label="Done when (one per line)" value={checks} onChange={setChecks} rows={4} />
      <Field label="Open questions (one per line)" value={questions} onChange={setQuestions} rows={4} />
      {problem && (
        <p role="alert" className="text-danger">
          {problem}
        </p>
      )}
      <div className="flex gap-3">
        <Button type="submit">Save</Button>
        <Button onClick={() => void onDone(false)}>Cancel</Button>
      </div>
    </form>
  );
}

type FieldProps = { label: string; value: string; onChange: (value: string) => void; rows: number };

function Field({ label, value, onChange, rows }: FieldProps) {
  return (
    <label className="block">
      <span className="mb-2 block text-small">{label}</span>
      <textarea
        rows={rows}
        maxLength={5000}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={`${area} field-sizing-content py-2`}
      />
    </label>
  );
}
