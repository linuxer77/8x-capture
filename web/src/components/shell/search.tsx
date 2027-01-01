"use client";

import { LaptopIcon, MagnifyingGlassIcon, VideoCameraIcon } from "@phosphor-icons/react/ssr";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { IssueState } from "@/components/issue-state";
import { Poster } from "@/components/poster";
import { ProjectTile } from "@/components/project-tile";
import { Command, CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { useSidebar } from "@/components/ui/sidebar";
import { api, type IssueSummary, type OwnVideo, type ProjectSummary } from "@/lib/api";
import { when } from "@/lib/format";
import { canRecord } from "@/lib/recorder/session";
import { useRecordings } from "@/lib/recorder/use-recordings";
import { places } from "./places";

type Found = { videos: OwnVideo[]; projects: ProjectSummary[]; issues: IssueSummary[]; missing: boolean };

/** Finds anything by its name. Ctrl or Cmd with K opens it from every page. */
export function Search({ signedIn }: { signedIn: boolean }) {
  const [open, setOpen] = useState(false);
  const { setOpenMobile } = useSidebar();

  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "k" || !(event.metaKey || event.ctrlKey) || event.shiftKey || event.altKey) return;
      event.preventDefault();
      setOpen((open) => !open);
    };
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  }, []);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex h-9 items-center gap-2.5 rounded-control bg-line px-2 text-text-2 transition-colors duration-(--dur-fast) hover:bg-line-strong hover:text-text pointer-coarse:h-11"
      >
        <MagnifyingGlassIcon aria-hidden size={18} />
        Search
        <kbd className="ml-auto font-sans text-small font-normal text-text-3 pointer-coarse:hidden">Ctrl K</kbd>
      </button>
      <CommandDialog
        open={open}
        onOpenChange={setOpen}
        title="Search"
        description="Find a video, a project or an issue."
        className="w-[min(36rem,calc(100vw-2rem))] max-w-none! bg-raised ring-1 ring-line-strong"
      >
        <Results
          signedIn={signedIn}
          onLeave={() => {
            setOpen(false);
            setOpenMobile(false);
          }}
        />
      </CommandDialog>
    </>
  );
}

function Results({ signedIn, onLeave }: { signedIn: boolean; onLeave: () => void }) {
  const router = useRouter();
  const local = useRecordings();
  const [found, setFound] = useState<Found>();

  useEffect(() => {
    if (!signedIn) return;
    let current = true;
    void findAll().then((all) => current && setFound(all));
    return () => {
      current = false;
    };
  }, [signedIn]);

  function go(href: Route) {
    onLeave();
    router.push(href);
  }

  const recordings = (local?.finished ?? []).filter(({ shared }) => !shared?.ready);
  return (
    <Command loop>
      <CommandInput placeholder="Find a video, a project or an issue" />
      <CommandList className="max-h-[min(24rem,60dvh)]">
        <CommandEmpty className="text-text-2">{signedIn && !found ? "Looking…" : "Nothing has that name."}</CommandEmpty>
        <CommandGroup heading="Go to">
          {canRecord() && (
            <CommandItem value="Record a video" onSelect={() => go("/record")}>
              <VideoCameraIcon aria-hidden weight="duotone" />
              Record a video
            </CommandItem>
          )}
          {places.map(({ href, name, icon: Icon }) => (
            <CommandItem key={href} value={name} onSelect={() => go(href)}>
              <Icon aria-hidden weight="duotone" />
              {name}
            </CommandItem>
          ))}
        </CommandGroup>
        {!!found?.projects.length && (
          <CommandGroup heading="Projects">
            {found.projects.map(({ slug, name, workspace_name }) => (
              <CommandItem key={slug} value={`${slug} ${name}`} onSelect={() => go(`/projects/${slug}`)}>
                <ProjectTile small slug={slug} name={name} />
                <span className="truncate">{name}</span>
                <span className="ml-auto truncate pl-4 text-text-2">{workspace_name}</span>
              </CommandItem>
            ))}
          </CommandGroup>
        )}
        {!!(recordings.length || found?.videos.length) && (
          <CommandGroup heading="Videos">
            {recordings.map(({ id, title, startedAt }) => {
              const name = title ?? `Recording from ${when(startedAt)}`;
              return (
                <CommandItem key={id} value={`${id} ${name}`} onSelect={() => go(`/edit/${id}`)}>
                  <LaptopIcon aria-hidden weight="duotone" />
                  <span className="truncate">{name}</span>
                </CommandItem>
              );
            })}
            {found?.videos.map(({ id, share_id, title, has_poster }) => (
              <CommandItem key={id} value={`${id} ${title}`} onSelect={() => go(`/v/${share_id}`)}>
                <span className="relative aspect-video w-9 shrink-0 overflow-hidden rounded-[0.25rem] bg-line-strong">
                  {has_poster && <Poster shareId={share_id} />}
                </span>
                <span className="truncate">{title}</span>
              </CommandItem>
            ))}
          </CommandGroup>
        )}
        {!!found?.issues.length && (
          <CommandGroup heading="Issues">
            {found.issues.map(({ project, project_name, number, title, done }) => (
              <CommandItem key={`${project} ${number}`} value={`${project} #${number} ${title}`} onSelect={() => go(`/projects/${project}/${number}`)}>
                <IssueState done={done} />
                <span className="truncate">{title}</span>
                <span className="ml-auto shrink-0 pl-4 text-text-2">
                  {project_name} #{number}
                </span>
              </CommandItem>
            ))}
          </CommandGroup>
        )}
      </CommandList>
      {found?.missing && (
        <p role="alert" className="px-3 py-2 text-small text-danger">
          Some things couldn’t be loaded, so they’re missing here.
        </p>
      )}
    </Command>
  );
}

/** Everything they have. It's asked for when the search opens, so it's never old. */
async function findAll(): Promise<Found> {
  const found: Found = { videos: [], projects: [], issues: [], missing: false };
  const videos = async () => {
    let cursor: string | undefined;
    do {
      const { data } = await api.GET("/v1/videos", { params: { query: { cursor } } });
      if (!data) throw new Error("Not loaded");
      found.videos.push(...data.videos);
      cursor = data.next ?? undefined;
    } while (cursor);
  };
  const projects = async () => {
    const { data } = await api.GET("/v1/projects");
    if (!data) throw new Error("Not loaded");
    found.projects = data;
    const lists = await Promise.all(data.map(({ slug }) => api.GET("/v1/projects/{slug}/issues", { params: { path: { slug } } })));
    if (lists.some((list) => !list.data)) found.missing = true;
    found.issues = lists.flatMap((list) => list.data ?? []);
  };
  const ends = await Promise.allSettled([videos(), projects()]);
  if (ends.some(({ status }) => status === "rejected")) found.missing = true;
  return found;
}
