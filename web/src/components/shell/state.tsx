"use client";

import { type ReactNode, useState } from "react";
import { SidebarProvider } from "@/components/ui/sidebar";
import { useKept } from "@/lib/use-kept";

type ShellStateProps = { /** Starts closed, and isn't remembered: the page is about a video. */ wide?: boolean; children: ReactNode };

/** Whether the sidebar is open. Someone who closes it finds it closed next time. */
export function ShellState({ wide, children }: ShellStateProps) {
  const [kept, keep] = useKept("sidebar", ["open", "closed"]);
  const [opened, setOpened] = useState(false);
  return (
    <SidebarProvider
      data-inside
      open={wide ? opened : kept === "open"}
      onOpenChange={wide ? setOpened : (open) => keep(open ? "open" : "closed")}
    >
      {children}
    </SidebarProvider>
  );
}
