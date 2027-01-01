"use client";

import { useRouter } from "next/navigation";
import { type ReactNode, useState } from "react";
import { Button } from "@/components/button";
import { Choice } from "@/components/choice";
import { Fact, Facts } from "@/components/facts";
import { PickVideo } from "@/components/pick-video";
import { api, NO_CONNECTION, type Project } from "@/lib/api";
import type { ForIssue } from "@/lib/recorder/store";

/** What's being recorded for: a new issue, or the fix of one. */
export type Target = { project: Project; areaId: string; fixes?: { number: number; title: string } };

export type Draft = { areaId: string; title: string; details: string; assigneeId: string };
const NOBODY = "nobody";

export const emptyDraft = (target?: Target): Draft => ({
  areaId: target?.areaId ?? "",
  title: "",
  details: "",
  assigneeId: NOBODY,
});

export function forIssue({ project, fixes }: Target, { areaId, title, details, assigneeId }: Draft): ForIssue {
  return {
    project: project.slug,
    projectName: project.name,
    number: fixes?.number,
    areaId,
    areaName: project.areas.find(({ id }) => id === areaId)?.name,
    title: title.trim() || undefined,
    details: details.trim() || undefined,
    assigneeId: assigneeId === NOBODY ? undefined : assigneeId,
  };
}

type NewIssueProps = {
  target: Target;
  draft: Draft;
  onChange: (draft: Draft) => void;
  /** What's recorded with, and the button that starts it. Missing on a phone, which can't record its screen. */
  recording?: ReactNode;
  start?: ReactNode;
};

/** One form, like a new issue on GitHub. It can be sent as it is, or with a recording that shows it. */
export function NewIssue({ target, draft, onChange, recording, start }: NewIssueProps) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();
  const { project } = target;

  async function create() {
    if (busy) return;
    const { title, details, areaId, assigneeId } = forIssue(target, draft);
    if (!title) return setProblem("Enter a title. Only a recording can name itself.");
    setBusy(true);
    const { data, error } = await api
      .POST("/v1/projects/{slug}/issues", {
        params: { path: { slug: project.slug } },
        body: { title, details: details ?? "", area_id: areaId!, assignee_id: assigneeId },
      })
      .catch(() => ({ data: undefined, error: undefined }));
    setBusy(false);
    if (!data) return setProblem(error?.message ?? NO_CONNECTION);
    // Going back shows this page as it was left.
    onChange(emptyDraft(target));
    router.push(`/projects/${project.slug}/${data.number}`);
    router.refresh();
  }

  const change = (part: Partial<Draft>) => {
    setProblem(undefined);
    onChange({ ...draft, ...part });
  };
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void create();
      }}
      className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_17rem]"
    >
      <div className="grid min-w-0 gap-4">
        <h1 className="sr-only">New issue in {project.name}</h1>
        <div className="card focus-within:shadow-[0_0_0_1px_var(--color-control-line)]">
          <input
            aria-label="Title"
            placeholder={recording ? "Title, or leave it for AI to write" : "Title"}
            value={draft.title}
            maxLength={200}
            autoComplete="off"
            onChange={(event) => change({ title: event.target.value })}
            // Enter in a title shouldn't send a half-written issue.
            onKeyDown={(event) => event.key === "Enter" && event.preventDefault()}
            className="h-14 w-full bg-transparent px-4 text-[1.0625rem] font-medium outline-none placeholder:font-normal placeholder:text-text-3"
          />
          <textarea
            aria-label="Details"
            placeholder="What happened, and what should have?"
            rows={4}
            maxLength={10_000}
            value={draft.details}
            onChange={(event) => change({ details: event.target.value })}
            className="field-sizing-content block max-h-96 min-h-32 w-full resize-none border-t border-line bg-transparent px-4 py-3.5 text-base outline-none placeholder:text-text-3 sm:text-body"
          />
        </div>
        {recording}
        {problem && (
          <p role="alert" className="text-danger">
            {problem}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-end gap-3">
          <UseVideo target={target} draft={draft} />
          <Button type="submit" variant={start ? "secondary" : "primary"} aria-disabled={busy}>
            {busy ? "Creating…" : start ? "Create without a video" : "Create issue"}
          </Button>
          {start}
        </div>
      </div>
      <Facts label="About this issue">
        <Fact name="Assignee">
          <Choice
            plain
            label="Assign to"
            value={draft.assigneeId}
            onChange={(assigneeId) => change({ assigneeId })}
            items={[
              { value: NOBODY, label: "Nobody yet" },
              ...project.people.map(({ id, name, you }) => ({ value: id, label: you ? `${name} (you)` : name })),
            ]}
          />
        </Fact>
        <Fact name="Area">
          <Choice
            plain
            label="Area"
            value={draft.areaId}
            onChange={(areaId) => change({ areaId })}
            items={project.areas.map(({ id, name }) => ({ value: id, label: name }))}
          />
        </Fact>
      </Facts>
    </form>
  );
}

/** A video they already have, instead of a new recording. */
export function UseVideo({ target, draft }: { target: Target; draft: Draft }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const { project, fixes } = target;
  const { slug } = project;

  async function pick(video_id: string) {
    const { title, details, areaId, assigneeId } = forIssue(target, draft);
    const { data, error } = fixes
      ? await api.POST("/v1/projects/{slug}/issues/{number}/events", {
          params: { path: { slug, number: fixes.number } },
          body: { kind: "completed", body: "", video_id },
        })
      : await api.POST("/v1/projects/{slug}/issues", {
          params: { path: { slug } },
          body: { title, details: details ?? "", area_id: areaId!, assignee_id: assigneeId, video_id },
        });
    if (!data) return error.message;
    router.push(`/projects/${slug}/${data.number}`);
    router.refresh();
  }

  return (
    <>
      <Button variant="quiet" onClick={() => setOpen(true)}>
        Use a video you have
      </Button>
      <PickVideo open={open} onClose={() => setOpen(false)} onPick={pick} />
    </>
  );
}
