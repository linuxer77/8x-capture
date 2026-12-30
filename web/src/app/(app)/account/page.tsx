import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { type ReactNode, Suspense } from "react";
import { Initials } from "@/components/initials";
import { LinkButton } from "@/components/link-button";
import { LoadingMark } from "@/components/loading-mark";
import { getUser } from "@/lib/server-api";
import { SignOut, SignOutEverywhere } from "./sign-out";

export const metadata: Metadata = { title: "Account" };

export default function AccountPage() {
  return (
    <main className="mx-auto w-full max-w-[90rem] flex-1 px-5 pt-6 pb-24 sm:px-10 sm:pt-10">
      <h1 className="page-title flex min-h-11 items-center">Account</h1>
      <div className="mt-10 max-w-[60rem] sm:mt-14">
        <Suspense fallback={<LoadingMark />}>
          <Details />
        </Suspense>
      </div>
    </main>
  );
}

const date = new Intl.DateTimeFormat("en", { dateStyle: "long" });

async function Details() {
  const user = await getUser();
  if (!user) redirect("/sign-in");
  const methods = [user.has_password && "Email and password", user.has_github && "GitHub"];
  return (
    <>
      <div className="mb-12 flex items-center gap-4 sm:gap-6">
        <Initials name={user.name} large />
        <div className="min-w-0">
          <p className="line-clamp-2 text-title-2 wrap-anywhere">{user.name}</p>
          <p className="mt-1 wrap-anywhere text-text-2">{user.email}</p>
        </div>
      </div>

      <Section title="Sign-in details">
        <dl className="space-y-4">
          <Row label="You sign in with">{methods.filter(Boolean).join(", ")}</Row>
          <Row label="Member since">{date.format(new Date(user.created_at))}</Row>
        </dl>
      </Section>
      <Section title="Coding agents">
        <p className="mb-5 max-w-[62ch] text-text-2">Connect Claude Code, Codex or Cursor, and see or remove the keys they use.</p>
        <LinkButton href="/mcp">Open MCP</LinkButton>
      </Section>
      <Section title="This browser">
        <p className="max-w-[62ch] text-text-2">
          Signing out doesn’t delete the{" "}
          <Link href="/library" className="text-link text-text">
            recordings kept here
          </Link>
          . Anyone who uses this browser can still open them, so delete them first on a computer you share.
        </p>
        <SignOut />
      </Section>
      <Section title="Every device">
        <p className="max-w-[62ch] text-text-2">
          If you lost a device, or stayed signed in somewhere, you can end every session at once.
        </p>
        <SignOutEverywhere />
      </Section>
    </>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid gap-x-10 gap-y-4 border-t border-line-strong py-8 md:grid-cols-[1fr_2fr]">
      <h2 className="text-title-3">{title}</h2>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-x-6 gap-y-1 sm:grid-cols-[11.25rem_1fr]">
      <dt className="text-text-2">{label}</dt>
      <dd className="min-w-0 wrap-anywhere">{children}</dd>
    </div>
  );
}
