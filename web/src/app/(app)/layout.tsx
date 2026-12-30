import { Sidebar } from "@/components/sidebar";

/** Every page inside: the sidebar on the left, or along the bottom of a phone. */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div data-inside className="flex flex-1">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col max-sm:pb-16">{children}</div>
    </div>
  );
}
