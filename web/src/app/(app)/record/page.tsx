import type { Metadata } from "next";
import { RecordScreen } from "./record-screen";

export const metadata: Metadata = { title: "Record" };

export default function RecordPage() {
  return (
    <main className="flex flex-1 flex-col px-6 pt-6 pb-16 sm:pt-10">
      <RecordScreen />
    </main>
  );
}
