import { UserCircleIcon } from "@phosphor-icons/react/ssr";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { type ReactNode, Suspense } from "react";
import { Initials } from "@/components/initials";
import { LoadingMark } from "@/components/loading-mark";
import { PageHead } from "@/components/page-head";
import { getUser } from "@/lib/server-api";
import { SignOut, SignOutEverywhere } from "./sign-out";

export const metadata: Metadata = { title: "Account" };

export default function AccountPage() {
  return (
    <main className="shell flex-1 pt-3 pb-24">
      <PageHead icon={UserCircleIcon} title="Account" />
      <div className="max-w-[40rem]">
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
      <dl className="card divide-y divide-line px-4">
        <Row label="Name">
          <span className="flex min-w-0 items-center justify-end gap-2.5">
            <Initials small name={user.name} />
            <span className="min-w-0 wrap-anywhere">{user.name}</span>
          </span>
        </Row>
        <Row label="Email">{user.email}</Row>
        <Row label="You sign in with">{methods.filter(Boolean).join(", ")}</Row>
        <Row label="Member since">{date.format(new Date(user.created_at))}</Row>
      </dl>
      <div className="mt-6 flex flex-wrap gap-3">
        <SignOut />
        <SignOutEverywhere />
      </div>
      <p className="mt-4 max-w-[62ch] text-small font-normal text-text-2">
        Signing out doesn’t delete the{" "}
        <Link href="/library" className="text-link text-text">
          videos kept in this browser
        </Link>
        . On a computer you share, delete them first.
      </p>
    </>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-h-12 items-center justify-between gap-6 py-2">
      <dt className="shrink-0 text-text-2">{label}</dt>
      <dd className="min-w-0 text-right wrap-anywhere">{children}</dd>
    </div>
  );
}
