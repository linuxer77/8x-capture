import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { type ReactNode, Suspense } from "react";
import { Faces } from "@/components/faces";
import { LinkButton } from "@/components/link-button";
import { LoadingMark } from "@/components/loading-mark";
import { PrismLight } from "@/components/prism-light";
import type { Workspace } from "@/lib/api";
import { count } from "@/lib/format";
import { getWorkspace, getWorkspaces } from "@/lib/server-api";
import { NewWorkspace, NewWorkspaceButton } from "./new-workspace";

export const metadata: Metadata = { title: "Workspaces" };

export default function WorkspacesPage() {
  return (
    <main className="mx-auto w-full max-w-[90rem] flex-1 px-5 pt-6 pb-24 sm:px-10 sm:pt-10">
      <Suspense
        fallback={
          <>
            <Top />
            <LoadingMark />
          </>
        }
      >
        <Content />
      </Suspense>
    </main>
  );
}

function Top({ children }: { children?: ReactNode }) {
  return (
    <div className="mb-10 flex min-h-11 flex-wrap items-center justify-between gap-x-6 gap-y-3">
      <h1 className="page-title">Workspaces</h1>
      {children}
    </div>
  );
}

async function Content() {
  const all = await getWorkspaces();
  if (!all?.length) {
    return (
      <>
        <Top />
        <Welcome title={all ? "Create your first workspace" : "One place for a team’s videos"}>
          {all ? (
            <NewWorkspace />
          ) : (
            <LinkButton variant="primary" href="/sign-in?next=/workspaces">
              Sign in to see workspaces
            </LinkButton>
          )}
        </Welcome>
      </>
    );
  }
  return (
    <>
      <Top>
        <NewWorkspaceButton />
      </Top>
      <ul className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
        {all.map(({ id, name, members, videos }) => {
          // For the pictures and faces. The card doesn't wait for them, and works without them.
          const inside = getWorkspace(id).catch(() => null);
          return (
            <li key={id} className="min-w-0">
              <Link href={`/workspaces/${id}`} className="group block h-full rounded-video">
                <span className="prism-rim flex h-full flex-col overflow-hidden rounded-video bg-surface transition-colors duration-(--dur-fast) group-hover:bg-raised">
                  <Suspense fallback={<span className="aspect-video bg-black" />}>
                    <Cover inside={inside} name={name} />
                  </Suspense>
                  <span className="flex flex-1 flex-wrap items-start justify-between gap-x-4 gap-y-3 p-5">
                    <span className="min-w-0 flex-1 basis-40">
                      <span className="line-clamp-2 text-title-3 wrap-anywhere">{name}</span>
                      <span className="mt-1 block text-small font-normal text-text-2">
                        {count(videos, "video")}, {members === 1 ? "only you" : count(members, "member")}
                      </span>
                    </span>
                    <Suspense>
                      <Members inside={inside} />
                    </Suspense>
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}

type Inside = { inside: Promise<Workspace | "signed-out" | null> };

async function Members({ inside }: Inside) {
  const workspace = await inside;
  if (!workspace || workspace === "signed-out") return null;
  return (
    <span className="self-end">
      <Faces names={workspace.members.map((member) => member.name)} total={workspace.members.length} />
    </span>
  );
}

/** Its newest videos, or its first letter while there are none. */
async function Cover({ inside, name }: Inside & { name: string }) {
  const workspace = await inside;
  const videos = workspace && workspace !== "signed-out" ? workspace.videos : [];
  const pictures = videos.filter((video) => video.has_poster).slice(0, 3);
  if (!pictures.length) {
    return (
      <span aria-hidden className="relative isolate grid aspect-video place-items-center overflow-hidden bg-canvas">
        <span className="absolute inset-0 -z-10 bg-[radial-gradient(rgb(255_255_255/0.16)_1px,transparent_1px)] mask-[radial-gradient(closest-side,#000,transparent)] bg-size-[1.125rem_1.125rem] bg-center" />
        <span className="prism-rim grid size-18 place-items-center rounded-video bg-raised text-title-2 uppercase">
          {[...name.trim()][0]}
        </span>
      </span>
    );
  }
  return (
    <span
      className={`relative isolate grid aspect-video gap-px overflow-hidden bg-black ${
        pictures.length > 1 ? "grid-cols-[2fr_1fr]" : ""
      } ${pictures.length > 2 ? "grid-rows-2" : ""}`}
    >
      {pictures.map(({ id, share_id }, index) => (
        <span key={id} className={`relative overflow-hidden bg-canvas ${pictures.length > 2 && !index ? "row-span-2" : ""}`}>
          <Image src={`/api/v1/share/${share_id}/poster`} alt="" fill unoptimized className="object-cover object-left-top" />
        </span>
      ))}
    </span>
  );
}

function Welcome({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="prism-rim relative isolate grid items-center overflow-hidden rounded-video bg-black lg:min-h-[30rem] lg:grid-cols-2">
      <PrismLight kind="fan" className="-inset-y-[20%] -right-[20%] left-[20%] opacity-50" />
      <div className="max-w-md p-6 sm:p-10 lg:p-14">
        <h2 className="text-title-2">{title}</h2>
        <p className="mt-3 mb-8 text-text-2">
          Keep a team’s videos together. Everyone in a workspace can watch what’s put in it, even private videos.
        </p>
        {children}
      </div>
      {/* Lighten drops the picture's black background. */}
      <Image src="/glass-x.webp" alt="" width={836} height={470} className="w-full mask-b-from-60% mask-b-to-78% mix-blend-lighten max-lg:hidden" />
    </section>
  );
}
