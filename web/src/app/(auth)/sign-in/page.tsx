import type { Metadata } from "next";
import { Suspense } from "react";
import { LoadingMark } from "@/components/loading-mark";
import { AuthPage } from "../auth-page";

export const metadata: Metadata = { title: "Sign in" };

export default function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  return (
    <>
      <h1 className="mb-8 text-title-2">Sign in</h1>
      <Suspense fallback={<LoadingMark />}>
        <AuthPage mode="sign-in" search={searchParams} />
      </Suspense>
    </>
  );
}
