import { Shell } from "@/components/shell";

/** The video needs the width, so the sidebar starts closed. */
export default function EditLayout({ children }: { children: React.ReactNode }) {
  return <Shell wide>{children}</Shell>;
}
