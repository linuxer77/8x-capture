import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { LinkButton } from "@/components/link-button";
import { LoadingMark } from "@/components/loading-mark";
import { PrismLight } from "@/components/prism-light";
import { withNext } from "@/lib/next-path";
import { getInvitation } from "@/lib/server-api";
import { Join } from "./join";

export const metadata: Metadata = { title: "Join a workspace", robots: { index: false }, referrer: "no-referrer" };

export default function JoinPage({ params }: PageProps<"/join/[token]">) {
  return (
    <main className="mx-auto w-full max-w-xl flex-1 px-5 pt-[14dvh] pb-24 sm:px-10">
      <div className="prism-rim relative isolate overflow-hidden rounded-video bg-surface px-6 pt-44 pb-8 sm:px-10 sm:pb-10">
        <PrismLight kind="beam" className="-inset-x-[20%] -top-24 h-80 opacity-80" />
        <Suspense fallback={<LoadingMark />}>
          <Content params={params} />
        </Suspense>
      </div>
    </main>
  );
}

async function Content({ params }: Pick<PageProps<"/join/[token]">, "params">) {
  const { token } = await params;
  const invitation = await getInvitation(token);
  if (invitation === "signed-out") {
    const here = `/join/${token}`;
    return (
      <>
        <h1 className="page-title">You’re invited to a workspace</h1>
        <p className="mt-3 text-text-2">Sign in or create an account to see it and join.</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <LinkButton href={withNext("/sign-up", here)} variant="primary">
            Create account
          </LinkButton>
          <LinkButton href={withNext("/sign-in", here)}>Sign in</LinkButton>
        </div>
      </>
    );
  }
  if (!invitation) {
    return (
      <>
        <h1 className="page-title">This invite link doesn’t work</h1>
        <p className="mt-3 text-text-2">It may have been replaced. Ask for a new one.</p>
      </>
    );
  }
  if (invitation.joined) redirect(`/workspaces/${invitation.workspace_id}`);
  return (
    <>
      <h1 className="page-title wrap-anywhere">Join {invitation.name}</h1>
      <p className="mt-3 text-text-2">
        <span className="wrap-anywhere">{invitation.from}</span> invited you. You’ll see every video in it, and its
        members will see your name.
      </p>
      <Join token={token} workspace={invitation.workspace_id} />
    </>
  );
}
