import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { getUser } from "@/lib/server-api";
import { AccountLinks, PageLinks, PageLinksOn } from "./sidebar-links";

/** Names on a wide screen, icons on a narrow one, and a bar along the bottom of a phone. */
export function Sidebar() {
  return (
    <nav
      aria-label="Main"
      className="z-30 flex shrink-0 border-line bg-canvas max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:h-16 max-sm:border-t sm:sticky sm:top-0 sm:h-dvh sm:w-16 sm:flex-col sm:border-r sm:p-3 lg:w-56"
    >
      <Link
        href="/"
        aria-label="8x Capture, home"
        className="mb-6 flex h-10 items-center rounded-control max-sm:hidden sm:max-lg:justify-center lg:px-3"
      >
        <Image src="/mark.svg" alt="" width={24} height={24} unoptimized className="size-6 lg:hidden" />
        <Image src="/logo.svg" alt="" width={144} height={31} priority unoptimized className="w-36 max-lg:hidden" />
      </Link>
      <div className="flex gap-1 max-sm:flex-4 sm:flex-col">
        <Suspense fallback={<PageLinks />}>
          <PageLinksOn />
        </Suspense>
      </div>
      <div className="flex gap-1 max-sm:flex-1 sm:mt-auto sm:flex-col">
        <Suspense>
          <Account />
        </Suspense>
      </div>
    </nav>
  );
}

async function Account() {
  const user = await getUser().catch(() => null);
  return <AccountLinks name={user?.name} />;
}
