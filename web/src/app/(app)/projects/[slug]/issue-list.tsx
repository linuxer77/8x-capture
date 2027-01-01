"use client";

import { CheckCircleIcon, MagnifyingGlassIcon, RadioButtonIcon } from "@phosphor-icons/react/ssr";
import { useState } from "react";
import { Blank } from "@/components/blank";
import { Choice } from "@/components/choice";
import { IssueRows } from "@/components/issue-rows";
import { LinkButton } from "@/components/link-button";
import type { IssueSummary, Project } from "@/lib/api";

const ALL = "all";
const ME = "me";
const NOBODY = "nobody";

/** Like the issues of a repository: find, filter, and one line for each. */
export function IssueList({ project, issues }: { project: Project; issues: IssueSummary[] }) {
  const { slug, name, areas, people } = project;
  const [done, setDone] = useState(false);
  const [area, setArea] = useState(ALL);
  const [who, setWho] = useState(ALL);
  const [query, setQuery] = useState("");
  const you = people.find((person) => person.you);

  const words = query.trim().toLowerCase();
  const matching = issues.filter(
    (issue) =>
      (area === ALL || issue.area_id === area) &&
      (who === ALL || (who === NOBODY ? !issue.assignee_id : issue.assignee_id === (who === ME ? you?.id : who))) &&
      (!words || issue.title.toLowerCase().includes(words) || `#${issue.number}` === words),
  );
  const shown = matching.filter((issue) => issue.done === done);
  const narrowed = area !== ALL || who !== ALL || !!words;
  const create = `/projects/${slug}/new${area === ALL ? "" : `?area=${area}`}` as const;

  if (issues.length === 0) {
    return (
      <div className="card grid min-h-96 p-5">
        <Blank
          icon={RadioButtonIcon}
          title="No issues yet"
          action={
            <LinkButton variant="primary" href={create}>
              New issue
            </LinkButton>
          }
        >
          Found a bug? Record it, and the issue has the video and the steps.
        </Blank>
      </div>
    );
  }
  return (
    <>
      <h1 className="sr-only">Issues in {name}</h1>
      <div className="mb-4 flex items-center gap-3">
        <label className="card flex h-10 min-w-0 flex-1 items-center gap-2.5 px-3 focus-within:outline-2 focus-within:outline-text pointer-coarse:h-11">
          <MagnifyingGlassIcon aria-hidden size={16} className="shrink-0 text-text-2" />
          <input
            type="search"
            aria-label="Find an issue"
            placeholder="Find an issue"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="h-full min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-text-3 sm:text-body"
          />
        </label>
        <LinkButton variant="primary" href={create}>
          New issue
        </LinkButton>
      </div>
      <section aria-label="Issues" className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-b border-line px-4 py-2">
          <div role="group" aria-label="State" className="flex gap-5">
            {[false, true].map((state) => (
              <button
                key={String(state)}
                type="button"
                aria-pressed={done === state}
                onClick={() => setDone(state)}
                className="press flex h-8 items-center gap-2 rounded-small text-text-2 hover:text-text aria-pressed:font-medium aria-pressed:text-text pointer-coarse:h-11"
              >
                {state ? <CheckCircleIcon {...sign} /> : <RadioButtonIcon {...sign} />}
                <span>
                  {state ? "Completed" : "Open"}{" "}
                  <span className="text-text-2 tabular-nums">{matching.filter((issue) => issue.done === state).length}</span>
                </span>
              </button>
            ))}
          </div>
          <div className="flex min-w-0 gap-4 text-text-2 max-sm:-ml-4">
            <Choice
              plain
              label="Area"
              value={area}
              onChange={setArea}
              items={[{ value: ALL, label: "All areas" }, ...areas.map(({ id, name }) => ({ value: id, label: name }))]}
            />
            <Choice
              plain
              label="Assigned to"
              value={who}
              onChange={setWho}
              items={[
                { value: ALL, label: "Anyone" },
                { value: ME, label: "Assigned to you" },
                { value: NOBODY, label: "Nobody yet" },
                ...people.filter((person) => !person.you).map(({ id, name }) => ({ value: id, label: name })),
              ]}
            />
          </div>
        </div>
        {shown.length > 0 ? (
          <IssueRows issues={shown} />
        ) : (
          <p role="status" className="px-5 py-16 text-center text-text-2">
            {narrowed
              ? `No ${done ? "completed" : "open"} issues match.`
              : done
                ? "Nothing completed yet."
                : "Nothing open. Everything is completed."}
          </p>
        )}
      </section>
    </>
  );
}

const sign = { "aria-hidden": true, size: 16 };
