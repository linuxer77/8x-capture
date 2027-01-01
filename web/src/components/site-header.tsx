import { Suspense } from "react";
import { getUser } from "@/lib/server-api";
import { LinkButton } from "./link-button";
import { Logo } from "./logo";
import { SignInLink } from "./sign-in-link";

const sections = [
  { href: "#how", label: "How it works" },
  { href: "#try", label: "Try it" },
];

/** For the two pages outside the app: a shared video, and the landing page, which links to its own sections. */
export function SiteHeader({ home }: { home?: boolean }) {
  return (
    <header
      className={`relative z-20 mx-auto flex h-16 items-center justify-between gap-4 sm:h-20 bar:grid bar:grid-cols-[1fr_auto_1fr] ${home ? "w-[min(1320px,100%-2*var(--side))]" : "w-full max-w-[100rem] px-4 sm:px-6"}`}
    >
      <span className="justify-self-start">
        <Logo />
      </span>
      {home && (
        <nav aria-label="Main" className="hidden items-center gap-8 bar:flex">
          {sections.map(({ href, label }) => (
            <a
              key={href}
              href={href}
              className="rounded-small py-2 font-medium text-text-2 transition-colors duration-(--dur-fast) hover:text-text"
            >
              {label}
            </a>
          ))}
        </nav>
      )}
      <div className="col-start-3 flex h-11 items-center gap-1 justify-self-end sm:gap-2">
        <Suspense>
          <WayIn home={home} />
        </Suspense>
      </div>
    </header>
  );
}

/** One button: the dashboard for people who are signed in, and signing in for everyone else. Beside a video it stays quiet. */
async function WayIn({ home }: { home?: boolean }) {
  const look = { variant: home ? "prism" : "quiet", className: "h-9! px-3.5! pointer-coarse:h-10!" } as const;
  return (await getUser().catch(() => null)) ? (
    <LinkButton href="/library" {...look}>
      Dashboard
    </LinkButton>
  ) : (
    <SignInLink {...look} />
  );
}
