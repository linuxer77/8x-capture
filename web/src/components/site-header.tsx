import { Suspense } from "react";
import { getUser } from "@/lib/server-api";
import { LinkButton } from "./link-button";
import { Logo } from "./logo";
import { SignInLink } from "./sign-in-link";

const sections = [
  { href: "#how", label: "How it works" },
  { href: "#privacy", label: "Privacy" },
  { href: "#questions", label: "Questions" },
];

/** For the two pages outside the app: a shared video, and the landing page, which links to its own sections. */
export function SiteHeader({ home }: { home?: boolean }) {
  return (
    <header className="relative z-20 mx-auto flex h-16 w-full max-w-[1248px] items-center justify-between gap-4 px-4 sm:h-20 sm:px-6 bar:grid bar:grid-cols-[1fr_auto_1fr]">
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
          <WayIn variant={home ? "prism" : "secondary"} />
        </Suspense>
      </div>
    </header>
  );
}

/** One button: the dashboard for people who are signed in, and signing in for everyone else. */
async function WayIn({ variant }: { variant: "prism" | "secondary" }) {
  const size = "h-9! px-3.5! pointer-coarse:h-10!";
  return (await getUser().catch(() => null)) ? (
    <LinkButton href="/library" variant={variant} className={size}>
      Dashboard
    </LinkButton>
  ) : (
    <SignInLink variant={variant} className={size} />
  );
}
