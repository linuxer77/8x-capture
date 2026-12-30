"use client";

import type { Route } from "next";
import { usePathname } from "next/navigation";
import { withNext } from "@/lib/next-path";
import { LinkButton } from "./link-button";

/** Signing in from a page comes back to it. */
export function SignInLink() {
  const path = usePathname();
  return (
    <LinkButton
      href={(path === "/" ? "/sign-in" : withNext("/sign-in", path)) as Route}
      variant="quiet"
      className="h-9! px-3! hover:bg-white/6! max-sm:hidden pointer-coarse:h-10!"
    >
      Sign in
    </LinkButton>
  );
}
