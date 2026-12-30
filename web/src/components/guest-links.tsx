"use client";

import { Menu, MenuContent, MenuItem, MenuTrigger } from "@ui-sdk/react/menu";
import { Menu as MenuIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { withNext } from "@/lib/next-path";
import { shape, variants } from "./button";
import { item, menu } from "./menu";

/** Signing in from a page comes back to it. */
export function GuestLinks() {
  const path = usePathname();
  const to = (page: "/sign-in" | "/sign-up") => (path === "/" ? page : withNext(page, path)) as Route;
  return (
    <>
      <Link href={to("/sign-in")} className={`${shape} ${variants.quiet} h-9! hover:bg-white/6! max-bar:hidden pointer-coarse:h-11!`}>
        Sign in
      </Link>
      <Link href={to("/sign-up")} className={`${shape} ${variants.secondary} h-9! px-3.5! pointer-coarse:h-10!`}>
        Sign up
      </Link>
      <Menu>
        <MenuTrigger aria-label="Menu" className="press grid size-11 place-items-center rounded-control bar:hidden">
          <MenuIcon aria-hidden size={20} strokeWidth={1.5} />
        </MenuTrigger>
        <MenuContent align="end" sideOffset={10} className={menu}>
          <MenuItem className={item} render={<Link href={to("/sign-in")} />}>
            Sign in
          </MenuItem>
          <MenuItem className={item} render={<Link href="/library" />}>
            Recordings
          </MenuItem>
          <MenuItem className={item} render={<Link href="/record" />}>
            Record
          </MenuItem>
        </MenuContent>
      </Menu>
    </>
  );
}
