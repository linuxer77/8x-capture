import Link from "next/link";
import { Suspense } from "react";
import { getUser } from "@/lib/server-api";
import { Logo } from "./logo";

const link = "flex h-11 max-w-60 min-w-0 items-center rounded-small text-text-2 hover:text-text";

export function SiteHeader() {
  return (
    <header className="flex h-16 items-center justify-between gap-6 px-6 sm:h-20 sm:px-10">
      <Logo />
      <nav aria-label="Main" className="flex min-w-0 items-center gap-6">
        <Link href="/library" className={link}>
          Recordings
        </Link>
        <Suspense>
          <AccountLink />
        </Suspense>
      </nav>
    </header>
  );
}

async function AccountLink() {
  const user = await getUser().catch(() => null);
  return user ? (
    <Link href="/account" className={link}>
      <span className="truncate">{user.name}</span>
    </Link>
  ) : (
    <Link href="/sign-in" className={link}>
      Sign in
    </Link>
  );
}
