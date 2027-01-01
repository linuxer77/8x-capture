"use client";

import { Menu, MenuContent, MenuItem, MenuTrigger } from "@ui-sdk/react/menu";
import { CaretDownIcon, CheckIcon, FilmStripIcon, RadioButtonIcon, VideoCameraIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/button";
import { Choice } from "@/components/choice";
import { Fact, Facts } from "@/components/facts";
import { Faces } from "@/components/faces";
import { IssueState } from "@/components/issue-state";
import { LocalTime } from "@/components/local-time";
import { item, menu } from "@/components/menu";
import { PlanText } from "@/components/notes/plan";
import { useNotes } from "@/components/notes/use-notes";
import { PickVideo } from "@/components/pick-video";
import type { PlayerHandle } from "@/components/player";
import { api, type Issue, NO_CONNECTION, type Project, type SharedVideo } from "@/lib/api";
import { canRecord } from "@/lib/recorder/session";
import { useReading } from "@/lib/share/session";
import { Activity } from "./activity";
import { IssueMenu } from "./issue-menu";
import { IssueVideo } from "./issue-video";

const NOBODY = "nobody";
const noChange = () => () => {};

type IssueViewProps = {
  project: Project;
  /** As it was when the page opened. */
  first: Issue;
  video: SharedVideo | null;
};

export function IssueView({ project, first, video }: IssueViewProps) {
  const router = useRouter();
  const [issue, setIssue] = useState(first);
  const [problem, setProblem] = useState<string>();
  const [choosing, setChoosing] = useState(false);
  const { number, share_id, done } = issue;
  const fix = issue.events.findLast(({ kind, share_id }) => kind === "completed" && share_id)?.share_id ?? undefined;
  const [wanted, setWanted] = useState<string>();
  const watching = wanted ?? share_id ?? fix;
  const player = useRef<PlayerHandle>(null);
  const [second, setSecond] = useState(0);
  const able = useSyncExternalStore(noChange, canRecord, () => false);

  const { notes, load: loadNotes } = useNotes(share_id ?? undefined);
  const reading = useReading(share_id ?? undefined);
  const plan = (notes?.plan === "ready" && notes.plan_body) || undefined;

  const path = { params: { path: { slug: project.slug, number } } };

  const load = useCallback(
    () =>
      api
        .GET("/v1/projects/{slug}/issues/{number}", { params: { path: { slug: project.slug, number } } })
        // If it can't be reached, what's already shown stays.
        .then(({ data }) => data && setIssue(data), () => {}),
    [project.slug, number],
  );

  // Coming back to the page shows it as it was left, and someone else may have written meanwhile.
  useEffect(() => {
    void load();
    const look = () => document.visibilityState === "visible" && void load();
    document.addEventListener("visibilitychange", look);
    return () => document.removeEventListener("visibilitychange", look);
  }, [load]);

  // The handoff can also name the issue.
  const busyReading = reading !== undefined;
  useEffect(() => {
    if (!busyReading) void loadNotes();
  }, [busyReading, loadNotes]);
  const planned = notes?.plan;
  useEffect(() => {
    if (planned === "ready") void load();
  }, [planned, load]);

  /** Shows the issue as it is after a change. Returns what went wrong, if anything did. */
  async function after(answer: Promise<{ data?: Issue; error?: { message: string } }>) {
    const { data, error } = await answer.catch(() => ({ data: undefined, error: undefined }));
    if (!data) return error?.message ?? NO_CONNECTION;
    setIssue(data);
    // So that the lists are right when they go back.
    router.refresh();
  }

  const add = (kind: "comment" | "completed" | "reopened", more?: { body?: string; at_ms?: number; video_id?: string }) =>
    after(
      api.POST("/v1/projects/{slug}/issues/{number}/events", { ...path, body: { kind, body: more?.body ?? "", ...more } }),
    );
  const tell = async (change: Promise<string | undefined>) => setProblem(await change);

  function seek(ms: number) {
    // The moments are in the video of the problem.
    if (watching !== share_id) setWanted(share_id ?? undefined);
    setTimeout(() => player.current?.seek(ms / 1000));
    window.scrollTo({ top: 0 });
  }

  function watch(shareId: string) {
    setWanted(shareId);
    window.scrollTo({ top: 0 });
  }

  const record = `/projects/${project.slug}/${number}/fix` as const;
  const names = [...new Set([issue.reporter_name, ...(issue.assignee_name ? [issue.assignee_name] : []), ...issue.events.map(({ author_name }) => author_name)])];
  return (
    <>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-x-8 gap-y-4">
        <div className="min-w-0 flex-1 basis-80">
          <h1 className="page-title wrap-anywhere">
            {issue.title} <span className="font-normal text-text-3">#{number}</span>
          </h1>
          <p className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-2 text-text-2">
            <span className="flex h-7 items-center gap-1.5 rounded-full px-2.5 font-medium text-text ring-1 ring-inset ring-line-strong">
              <IssueState done={done} />
              <span aria-hidden>{done ? "Completed" : "Open"}</span>
            </span>
            <span>
              {issue.reporter_name} opened this <LocalTime at={issue.created_at} />
            </span>
          </p>
        </div>
        <div className="flex items-center gap-2">
          {done ? (
            <Button onClick={() => void tell(add("reopened"))}>
              <RadioButtonIcon aria-hidden size={16} />
              Open again
            </Button>
          ) : (
            <Menu>
              <MenuTrigger render={<Button variant="primary" />}>
                Complete
                <CaretDownIcon aria-hidden size={16} />
              </MenuTrigger>
              <MenuContent align="end" className={menu}>
                {able && (
                  <MenuItem className={item} render={<Link href={record} />}>
                    <VideoCameraIcon {...sign} />
                    Record the fix
                  </MenuItem>
                )}
                <MenuItem className={item} onSelect={() => setChoosing(true)}>
                  <FilmStripIcon {...sign} />
                  Use a video you have
                </MenuItem>
                <MenuItem className={item} onSelect={() => void tell(add("completed"))}>
                  <CheckIcon {...sign} />
                  Without a video
                </MenuItem>
              </MenuContent>
            </Menu>
          )}
          <IssueMenu issue={issue} plan={plan} onSave={(body) => after(api.PATCH("/v1/projects/{slug}/issues/{number}", { ...path, body }))} />
        </div>
      </div>
      {problem && (
        <p role="alert" className="mb-5 text-danger">
          {problem}
        </p>
      )}

      <div className="grid items-start gap-x-8 gap-y-6 lg:grid-cols-[minmax(0,1fr)_17rem]">
        <div className="min-w-0">
          {share_id && fix && (
            <div role="group" aria-label="Video" className="mb-3 flex gap-5">
              {[
                { id: share_id, name: "The problem" },
                { id: fix, name: "The fix" },
              ].map(({ id, name }) => (
                <button
                  key={name}
                  type="button"
                  aria-pressed={watching === id}
                  onClick={() => setWanted(id)}
                  className="press h-8 rounded-small font-medium text-text-2 hover:text-text aria-pressed:text-text pointer-coarse:h-11"
                >
                  {name}
                </button>
              ))}
            </div>
          )}
          {watching && (
            <IssueVideo
              key={watching}
              ref={player}
              shareId={watching}
              video={watching === share_id ? (video ?? undefined) : undefined}
              notes={watching === share_id ? notes : undefined}
              onTime={(seconds) => setSecond(Math.floor(seconds))}
            />
          )}
          {(issue.details || plan || !watching) && (
            <div className={`card grid gap-6 p-5 ${watching ? "mt-5" : ""}`}>
              {issue.details && <p className="max-w-[70ch] whitespace-pre-line wrap-anywhere">{issue.details}</p>}
              {plan && (
                <article className="max-w-[70ch]">
                  <PlanText plan={plan} onSeek={seek} />
                  <p className="mt-5 text-small font-normal text-text-2">Written by AI from the recording. Check it before you build.</p>
                </article>
              )}
              {!watching && !issue.details && !plan && <p className="text-text-2">No video or details were added.</p>}
            </div>
          )}
          {(reading !== undefined || notes?.plan === "working") && (
            <p role="status" className="mt-5 text-text-2">
              {reading !== undefined
                ? `Reading the screen and the sound, ${Math.floor(reading * 100)}%. Keep this tab open.`
                : "AI is writing the steps. You can leave this page."}
            </p>
          )}
          <Activity
            issue={issue}
            second={watching === share_id ? second : undefined}
            onWrite={() => player.current?.pause()}
            onComment={(body, at_ms) => add("comment", { body, at_ms })}
            onRemove={async (id) => {
              const { error, response } = await api
                .DELETE("/v1/projects/{slug}/issues/{number}/events/{id}", {
                  params: { path: { slug: project.slug, number, id } },
                })
                .catch(() => ({ error: { message: NO_CONNECTION }, response: undefined }));
              await load();
              if (error && response?.status !== 404) return error.message;
            }}
            onSeek={seek}
            onWatch={watch}
          />
        </div>
        <div className="max-lg:row-start-1 lg:sticky lg:top-6">
          <Facts label="About this issue">
            <Fact name="Assignee">
              <Choice
                plain
                label="Assigned to"
                value={issue.assignee_id ?? NOBODY}
                onChange={(person) =>
                  void tell(
                    after(
                      api.PUT("/v1/projects/{slug}/issues/{number}/assignee", {
                        ...path,
                        body: { person: person === NOBODY ? undefined : person },
                      }),
                    ),
                  )
                }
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
                value={issue.area_id ?? NOBODY}
                onChange={(area_id) =>
                  area_id !== NOBODY &&
                  void tell(after(api.PATCH("/v1/projects/{slug}/issues/{number}", { ...path, body: { area_id } })))
                }
                items={[
                  ...project.areas.map(({ id, name }) => ({ value: id, label: name })),
                  ...(issue.area_id ? [] : [{ value: NOBODY, label: "No area" }]),
                ]}
              />
            </Fact>
            <Fact name="Taking part">
              <span title={names.join(", ")}>
                <span className="sr-only">Taking part: {names.join(", ")}</span>
                <Faces names={names} total={names.length} />
              </span>
            </Fact>
          </Facts>
        </div>
      </div>
      <PickVideo
        open={choosing}
        onClose={() => setChoosing(false)}
        onPick={async (video_id) => {
          const failure = await add("completed", { video_id });
          if (!failure) setChoosing(false);
          return failure;
        }}
      />
    </>
  );
}

const sign = { "aria-hidden": true, size: 16, className: "text-text-2" };
