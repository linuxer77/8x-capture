import { BuildingsIcon } from "@phosphor-icons/react/ssr";
import type { Metadata } from "next";
import Link from "next/link";
import { type ReactNode, Suspense } from "react";
import { Blank } from "@/components/blank";
import { LinkButton } from "@/components/link-button";
import { LoadingMark } from "@/components/loading-mark";
import { PageHead } from "@/components/page-head";
import { count } from "@/lib/format";
import { getWorkspaces } from "@/lib/server-api";
import { NewOrganization, NewOrganizationButton } from "./new-organization";

export const metadata: Metadata = { title: "Organizations" };

export default function OrganizationsPage() {
  return (
    <main className="shell flex-1 pt-3 pb-24">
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
    <PageHead icon={BuildingsIcon} title="Organizations">
      {children}
    </PageHead>
  );
}

async function Content() {
  const all = await getWorkspaces();
  if (!all?.length) {
    return (
      <>
        <Top />
        <div className="card grid min-h-96 p-5">
          <Blank
            icon={BuildingsIcon}
            title={all ? "Create your first organization" : "One place for your team"}
            action={
              all ? (
                <div className="w-72 text-left">
                  <NewOrganization />
                </div>
              ) : (
                <LinkButton variant="primary" href="/sign-in?next=/organizations">
                  Sign in to see organizations
                </LinkButton>
              )
            }
          >
            Invite people with a link. Then share projects and videos with them.
          </Blank>
        </div>
      </>
    );
  }
  return (
    <>
      <Top>
        <NewOrganizationButton />
      </Top>
      <ul className="card divide-y divide-line overflow-hidden">
        {all.map(({ id, name, members, videos }) => (
          <li key={id}>
            <Link
              href={`/organizations/${id}`}
              className="flex items-center justify-between gap-6 px-4 py-4 -outline-offset-2 transition-colors duration-(--dur-fast) hover:bg-raised"
            >
              <span className="min-w-0 truncate font-medium">{name}</span>
              <span className="shrink-0 text-small font-normal text-text-2">
                {members === 1 ? "Only you" : count(members, "member")}, {count(videos, "video")}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
