import type { Route } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getUser } from "@/lib/server-api";
import { AccountMenu } from "./account-menu";
import { GuestLinks } from "./guest-links";
import { Logo } from "./logo";

type Page = "home" | "record" | "recordings" | "account";
type SiteHeaderProps = {
  current?: Page;
  /** For pages that use the whole width. */
  wide?: boolean;
};

const appLinks: { href: Route; label: string; page: Page }[] = [
  { href: "/record", label: "Record", page: "record" },
  { href: "/library", label: "Recordings", page: "recordings" },
];
const homeLinks = [
  { href: "#how", label: "How it works" },
  { href: "#privacy", label: "Privacy" },
  { href: "#questions", label: "Questions" },
];
const link =
  "press flex h-9 items-center rounded-control px-3 font-medium text-text-2 hover:bg-white/6 hover:text-text aria-[current=page]:bg-white/8 aria-[current=page]:text-text pointer-coarse:h-11";

/** Floats above the page and stays while it scrolls. */
export function SiteHeader({ current, wide }: SiteHeaderProps) {
  return (
    <header
      className={`sticky top-3 z-20 mx-auto mt-3 w-[calc(100%-24px)] sm:top-4 sm:mt-4 sm:w-[calc(100%-48px)] ${
        wide ? "max-w-[1392px]" : "max-w-[1200px]"
      }`}
    >
      <div className="floating flex h-14 items-center gap-2 rounded-[16px] bar:grid bar:grid-cols-[1fr_auto_1fr] bar:justify-items-start pr-1.5 pl-3 sm:pr-2.5 sm:pl-4">
        <Logo />
        <nav aria-label="Main" className="hidden items-center gap-1 bar:flex">
          {current === "home" &&
            homeLinks.map(({ href, label }) => (
              <a key={href} href={href} className={link}>
                {label}
              </a>
            ))}
          {appLinks
            .filter(({ page }) => current !== "home" || page === "recordings")
            .map(({ href, label, page }) => (
              <Link key={href} href={href} className={link} aria-current={current === page ? "page" : undefined}>
                {label}
              </Link>
            ))}
        </nav>
        <div className="ml-auto flex h-11 items-center justify-end gap-1 sm:gap-1.5">
          <Suspense>
            <Account current={current} />
          </Suspense>
        </div>
      </div>
    </header>
  );
}

async function Account({ current }: { current?: Page }) {
  const user = await getUser().catch(() => null);
  return user ? <AccountMenu name={user.name} email={user.email} current={current} /> : <GuestLinks />;
}
