import type { Metadata } from "next";
import { LinkButton } from "@/components/link-button";
import { Logo } from "@/components/logo";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <>
      <div className="flex h-16 items-center px-6 sm:h-20 sm:px-10">
        <Logo />
      </div>
      <main className="mx-auto mt-[16dvh] w-full max-w-[480px] px-6 pb-16">
        <h1 className="text-title-2">This page doesn’t exist</h1>
        <p className="mt-3 text-text-2">The address may be wrong, or the page may have been removed.</p>
        <LinkButton href="/" variant="primary" className="mt-6">
          Go to home page
        </LinkButton>
      </main>
    </>
  );
}
