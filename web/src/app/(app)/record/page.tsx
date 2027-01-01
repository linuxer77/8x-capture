import type { Metadata } from "next";
import { RecordScreen } from "./record-screen";

export const metadata: Metadata = { title: "Record" };

export default function RecordPage() {
  return (
    <main className="shell flex flex-1 flex-col pt-6 pb-24 sm:pt-10">
      <RecordScreen />
    </main>
  );
}
