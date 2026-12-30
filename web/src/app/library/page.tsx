import type { Metadata } from "next";
import { SiteHeader } from "@/components/site-header";
import { LocalList } from "./local-list";

export const metadata: Metadata = { title: "Recordings" };

export default function LibraryPage() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-[720px] flex-1 px-6 pt-6 pb-16 sm:pt-10">
        <LocalList />
      </main>
    </>
  );
}
