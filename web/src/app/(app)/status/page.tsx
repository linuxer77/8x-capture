import type { Metadata } from "next";
import { StatusPanel } from "./status-panel";

export const metadata: Metadata = { title: "System status", robots: { index: false } };

export default function StatusPage() {
  return (
    <main className="m-auto w-full max-w-[480px] px-6 py-16">
      <h1 className="text-title-2">System status</h1>
      <StatusPanel />
    </main>
  );
}
