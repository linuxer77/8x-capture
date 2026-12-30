"use client";

import { Button } from "@/components/button";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="m-auto w-full max-w-[480px] px-6 py-16">
      <h1 className="text-title-2">This page didn’t load</h1>
      <p className="mt-3 text-text-2">The server didn’t answer. Try again in a moment.</p>
      <Button className="mt-6" onClick={reset}>
        Try again
      </Button>
    </main>
  );
}
