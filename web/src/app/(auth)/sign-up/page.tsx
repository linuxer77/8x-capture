import type { Metadata } from "next";
import { Suspense } from "react";
import { LoadingMark } from "@/components/loading-mark";
import { AuthPage } from "../auth-page";

export const metadata: Metadata = { title: "Create your account" };

export default function SignUpPage({ searchParams }: PageProps<"/sign-up">) {
  return (
    <>
      <h1 className="mb-8 text-title-2">Create your account</h1>
      <Suspense fallback={<LoadingMark />}>
        <AuthPage mode="sign-up" search={searchParams} />
      </Suspense>
    </>
  );
}
