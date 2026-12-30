import Link from "next/link";
import { Suspense } from "react";
import { getUser } from "@/lib/server-api";
import { Logo } from "./logo";

export function SiteHeader() {
  return (
    <header className="flex h-16 items-center justify-between gap-6 px-6 sm:h-20 sm:px-10">
      <Logo />
      <Suspense>
        <AccountLink />
      </Suspense>
    </header>
  );
}

async function AccountLink() {
  const user = await getUser().catch(() => null);
  const style = "flex h-11 max-w-60 min-w-0 items-center rounded-small text-text-2 hover:text-text";
  return user ? (
    <Link href="/account" className={style}>
      <span className="truncate">{user.name}</span>
    </Link>
  ) : (
    <Link href="/sign-in" className={style}>
      Sign in
    </Link>
  );
}
