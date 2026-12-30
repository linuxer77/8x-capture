"use client";

import type { Route } from "next";
import { usePathname } from "next/navigation";
import type { ComponentProps } from "react";
import { withNext } from "@/lib/next-path";
import { LinkButton } from "./link-button";

/** Signing in from a page comes back to it, and from the landing page it leads into the app. */
export function SignInLink(props: Pick<ComponentProps<typeof LinkButton>, "variant" | "className">) {
  const path = usePathname();
  return (
    <LinkButton href={withNext("/sign-in", path === "/" ? "/library" : path) as Route} {...props}>
      Sign in
    </LinkButton>
  );
}
