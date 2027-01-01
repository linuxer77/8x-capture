"use client";

import { RecordIcon } from "@phosphor-icons/react/ssr";
import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { SidebarMenuButton, SidebarMenuItem, useSidebar } from "@/components/ui/sidebar";
import { withNext } from "@/lib/next-path";
import { places } from "./places";

type SideLinkProps = { href: Route; current?: boolean; className?: string; children: ReactNode };

/** One line in the sidebar. On a phone the sidebar covers the page, so it closes. */
export function SideLink({ href, current, className, children }: SideLinkProps) {
  const { setOpenMobile } = useSidebar();
  return (
    <SidebarMenuItem className={className}>
      <SidebarMenuButton
        isActive={current}
        className="gap-2.5 font-medium pointer-coarse:h-11"
        render={<Link href={href} aria-current={current ? "page" : undefined} onClick={() => setOpenMobile(false)} />}
      >
        {children}
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
}

export function Places({ path }: { path?: string }) {
  const pages = places.map(({ href, name, icon: Icon, inside }) => {
    // A project has its own line further down.
    const current = !!path && inside.test(path) && !/^\/projects\/./.test(path);
    return (
      <SideLink key={href} href={href} current={current}>
        <Icon aria-hidden size={18} weight={current ? "fill" : "duotone"} />
        {name}
      </SideLink>
    );
  });
  return (
    <>
      {/* A phone can't record its screen. */}
      <SideLink href="/record" current={path === "/record"} className="max-sm:hidden">
        <RecordIcon aria-hidden size={18} weight="fill" className="text-record" />
        Record
      </SideLink>
      {pages}
    </>
  );
}

/** The address is only known once the page is asked for. */
export function PlacesOn() {
  return <Places path={usePathname()} />;
}

export function ProjectLink({ slug, children }: { slug: string; children: ReactNode }) {
  const path = usePathname();
  const href = `/projects/${slug}` as const;
  return (
    <SideLink href={href} current={path === href || path.startsWith(`${href}/`)}>
      {children}
    </SideLink>
  );
}

/** The way back from a page that isn't in the sidebar itself. */
export function Crumb() {
  const path = usePathname();
  const place = places.find(({ href, inside }) => inside.test(path) && path !== href);
  if (!place) return null;
  return (
    <Link href={place.href} className="flex h-9 items-center gap-2 rounded-small px-1 font-medium text-text-2 transition-colors duration-(--dur-fast) hover:text-text pointer-coarse:h-11">
      <place.icon aria-hidden size={18} weight="duotone" />
      {place.name}
    </Link>
  );
}

/** Signing in from a page comes back to it. */
export function SignInLink() {
  const path = usePathname();
  return (
    <Link href={withNext("/sign-in", path) as Route} className="flex h-11 items-center rounded-small font-medium text-text-2 hover:text-text">
      Sign in
    </Link>
  );
}
