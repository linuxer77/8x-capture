import Link from "next/link";
import type { ReactNode } from "react";
import { clock } from "@/lib/format";

export type View = "gallery" | "list";

type CardProps = {
  href: string;
  title: string;
  durationMs?: number;
  /** An image that fills the frame, or a few words in its place. */
  picture: ReactNode;
  /** Who can see it, or whose it is. */
  details: ReactNode;
  date?: ReactNode;
  /** Small buttons at the end of the title. */
  children?: ReactNode;
  view?: View;
};

/** One video. The ones on this computer and the uploaded ones look the same. */
export function Card({ view = "gallery", ...props }: CardProps) {
  return view === "list" ? <Row {...props} /> : <Tile {...props} />;
}

function Tile({ href, title, durationMs, picture, details, date, children }: CardProps) {
  return (
    <li className="group/card relative flex min-w-0 flex-col rounded-panel bg-surface ring-1 ring-line transition-[background-color,box-shadow] duration-(--dur-fast) focus-within:ring-line-strong hover:bg-raised hover:ring-line-strong">
      <Link href={href} tabIndex={-1} aria-hidden className="block p-1.5 pb-0">
        <span className="relative grid aspect-video place-items-center overflow-hidden rounded-[0.625rem] bg-raised text-small text-text-2">
          {picture}
          {durationMs !== undefined && (
            <span className="absolute right-2 bottom-2 rounded-small bg-black/75 px-1.5 py-0.5 text-small text-text tabular-nums">{clock(durationMs)}</span>
          )}
        </span>
      </Link>
      <div className="flex flex-1 items-start gap-1 px-3.5 pt-3 pb-3.5">
        <div className="min-w-0 flex-1">
          <Link href={href} title={title} className="line-clamp-2 rounded-small font-medium wrap-anywhere">
            {title}
          </Link>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-small font-normal text-text-2">
            {details}
            {date}
          </div>
        </div>
        {children && <div className="-mt-1.5 -mr-2 flex shrink-0">{children}</div>}
      </div>
    </li>
  );
}

function Row({ href, title, durationMs, picture, details, date, children }: CardProps) {
  return (
    <li className="flex items-center gap-3 px-3 py-2 transition-colors duration-(--dur-fast) first:rounded-t-panel last:rounded-b-panel hover:bg-raised">
      <Link href={href} tabIndex={-1} aria-hidden className="shrink-0">
        <span className="relative grid aspect-video w-20 place-items-center overflow-hidden rounded-small bg-raised text-center text-[0.625rem] leading-tight text-text-2">{picture}</span>
      </Link>
      <div className="grid min-w-0 flex-1 items-center gap-x-6 gap-y-0.5 md:grid-cols-[minmax(0,1fr)_13rem_9rem_3.5rem]">
        <Link href={href} title={title} className="truncate rounded-small font-medium">
          {title}
        </Link>
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 text-small font-normal text-text-2">{details}</div>
        <div className="text-small font-normal text-text-2 max-md:hidden">{date}</div>
        <div className="text-right text-small font-normal text-text-2 tabular-nums max-md:hidden">{durationMs !== undefined && clock(durationMs)}</div>
      </div>
      {/* As wide as two buttons, so that the columns line up. */}
      <div className="flex shrink-0 justify-end md:w-18">{children}</div>
    </li>
  );
}

export const grid = "grid gap-5 sm:grid-cols-2 xl:grid-cols-3";
export const layouts: Record<View, string> = { gallery: grid, list: "card divide-y divide-line" };
