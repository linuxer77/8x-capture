import type { Metadata } from "next";
import { SiteHeader } from "@/components/site-header";
import { RecordScreen } from "./record-screen";

export const metadata: Metadata = { title: "Record" };

export default function RecordPage() {
  return (
    <>
      <SiteHeader current="record" />
      <main className="flex flex-1 flex-col px-6 pt-6 pb-16 sm:pt-10">
        <RecordScreen />
      </main>
    </>
  );
}
