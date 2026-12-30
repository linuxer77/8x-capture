import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { LoadingMark } from "@/components/loading-mark";
import { SiteHeader } from "@/components/site-header";
import { getUser } from "@/lib/server-api";
import { SignOut } from "./sign-out";

export const metadata: Metadata = { title: "Account" };

export default function AccountPage() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-[560px] px-6 pt-10 pb-16 sm:pt-16">
        <h1 className="text-title-2">Account</h1>
        <div className="mt-8">
          <Suspense fallback={<LoadingMark />}>
            <Details />
          </Suspense>
        </div>
      </main>
    </>
  );
}

const date = new Intl.DateTimeFormat("en", { dateStyle: "long" });

async function Details() {
  const user = await getUser();
  if (!user) redirect("/sign-in");
  const methods = [user.has_password && "Email and password", user.has_github && "GitHub"];
  return (
    <>
      <dl className="divide-y divide-line border-y border-line">
        <Row label="Name">{user.name}</Row>
        <Row label="Email">{user.email}</Row>
        <Row label="Sign-in method">{methods.filter(Boolean).join(", ")}</Row>
        <Row label="Member since">{date.format(new Date(user.created_at))}</Row>
      </dl>
      <SignOut />
    </>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-x-6 gap-y-1 py-3 sm:grid-cols-[160px_1fr]">
      <dt className="text-text-2">{label}</dt>
      <dd className="min-w-0 wrap-anywhere">{children}</dd>
    </div>
  );
}
