import type { Metadata } from "next";
import { Logo } from "@/components/logo";
import { StatusPanel } from "./status-panel";

export const metadata: Metadata = { title: "System status", robots: { index: false } };

export default function StatusPage() {
  return (
    <main className="m-auto w-full max-w-[480px] px-6 py-16">
      <Logo />
      <h1 className="mt-12 text-title-2">System status</h1>
      <StatusPanel />
    </main>
  );
}
