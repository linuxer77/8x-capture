"use client";

import { Film, LogIn, LogOut, Plug, UserPlus, UsersRound, Video } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { withNext } from "@/lib/next-path";
import { useSignOut } from "@/lib/use-sign-out";
import { Initials } from "./initials";

const line =
  "press flex items-center rounded-control font-medium text-text-2 hover:text-text aria-[current=page]:text-text max-sm:h-full max-sm:flex-1 max-sm:flex-col max-sm:justify-center max-sm:gap-1 max-sm:text-[0.6875rem] sm:h-10 sm:hover:bg-surface sm:aria-[current=page]:bg-raised sm:max-lg:justify-center lg:gap-3 lg:px-3";
const label = "min-w-0 truncate max-sm:max-w-full max-sm:px-2 sm:max-lg:sr-only";
const icon = { "aria-hidden": true, size: 18, strokeWidth: 1.5, className: "shrink-0" };

type LineProps = { href: Route; name: string; children: ReactNode; current?: boolean; className?: string };

function Line({ href, name, children, current, className = "" }: LineProps) {
  return (
    <Link href={href} title={name} aria-current={current ? "page" : undefined} className={`${line} ${className}`}>
      {children}
      <span className={label}>{name}</span>
    </Link>
  );
}

export function PageLinks({ path }: { path?: string }) {
  return (
    <>
      <Line href="/record" name="Record" current={path === "/record"}>
        <Video {...icon} />
      </Line>
      <Line href="/library" name="Recordings" current={path === "/library"}>
        <Film {...icon} />
      </Line>
      <Line href="/workspaces" name="Workspaces" current={path?.startsWith("/workspaces")}>
        <UsersRound {...icon} />
      </Line>
      <Line href="/mcp" name="MCP" current={path === "/mcp"}>
        <Plug {...icon} />
      </Line>
    </>
  );
}

/** The address is only known once the page is asked for. */
export function PageLinksOn() {
  return <PageLinks path={usePathname()} />;
}

/** Signing in from a page comes back to it. */
export function AccountLinks({ name }: { name?: string }) {
  const path = usePathname();
  const { busy, failed, signOut } = useSignOut("/v1/auth/logout");
  if (!name) {
    return (
      <>
        <Line href={withNext("/sign-in", path) as Route} name="Sign in">
          <LogIn {...icon} />
        </Line>
        <Line href={withNext("/sign-up", path) as Route} name="Sign up" className="max-sm:hidden">
          <UserPlus {...icon} />
        </Line>
      </>
    );
  }
  return (
    <>
      <Link
        href="/account"
        aria-label={`Account, ${name}`}
        title={name}
        aria-current={path === "/account" ? "page" : undefined}
        className={line}
      >
        <span className="-m-[0.4375rem] scale-75 sm:scale-[0.875]">
          <Initials name={name} />
        </span>
        <span className={label}>
          <span className="sm:hidden">Account</span>
          <span className="max-sm:hidden">{name}</span>
        </span>
      </Link>
      {/* On a phone it's on the account page. */}
      <button type="button" title="Sign out" onClick={() => void signOut()} className={`${line} max-sm:hidden`}>
        <LogOut {...icon} />
        <span className={label}>{busy ? "Signing out…" : "Sign out"}</span>
      </button>
      {failed && (
        <p
          role="alert"
          className="absolute bottom-3 left-full ml-3 w-64 rounded-control bg-raised p-3 text-small text-danger ring-1 ring-line-strong"
        >
          You’re still signed in. The server couldn’t be reached, so try again.
        </p>
      )}
    </>
  );
}
