import Link from "next/link";
import type { ReactNode } from "react";
import { clock } from "@/lib/format";

type CardProps = {
  href: string;
  title: string;
  durationMs: number;
  /** An image that fills the frame, or a few words in its place. */
  picture: ReactNode;
  /** Who can see it, and when it's from. */
  details: ReactNode;
  children: ReactNode;
};

/** One recording. The ones on this computer and the uploaded ones look the same. */
export function Card({ href, title, durationMs, picture, details, children }: CardProps) {
  return (
    <li className="flex min-w-0 flex-col">
      <Link href={href} className="group block rounded-panel">
        <div className="relative grid aspect-video place-items-center overflow-hidden rounded-panel bg-surface text-small text-text-2 prism-rim after:opacity-45 after:transition-opacity after:duration-(--dur-base) group-hover:after:opacity-100 group-focus-visible:after:opacity-100">
          {picture}
          <span className="absolute right-2 bottom-2 rounded-small bg-black/75 px-1.5 py-0.5 font-mono text-text">
            {clock(durationMs)}
          </span>
        </div>
        <span title={title} className="mt-4 line-clamp-2 text-title-3 wrap-anywhere underline-offset-4 group-hover:underline">
          {title}
        </span>
      </Link>
      <div className="mt-1 mb-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-small font-normal text-text-2">{details}</div>
      <div className="mt-auto flex items-center gap-2">{children}</div>
    </li>
  );
}

export const grid = "grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3";
