"use client";

import { ClosedCaptioningIcon, MagnifyingGlassIcon, ScanIcon, XIcon } from "@phosphor-icons/react/ssr";
import { useMemo } from "react";
import type { Line, ScreenLine } from "@/lib/api";
import { clock } from "@/lib/format";
import { find } from "@/lib/screen/text";

type FindProps = {
  query: string;
  onQuery: (query: string) => void;
  said: Line[];
  shown: ScreenLine[];
  /** Goes to a moment and stops there. */
  onShow: (ms: number) => void;
};

/** Finds a word in what was said and in what was on screen. */
export function Find({ query, onQuery, said, shown, onShow }: FindProps) {
  const matches = useMemo(() => find(query, said, shown), [query, said, shown]);
  const wanted = query.trim();
  return (
    <search className="block shrink-0 border-b border-line px-5 py-4">
      <div className="relative">
        <MagnifyingGlassIcon aria-hidden size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-text-2" />
        <input
          type="text"
          enterKeyHint="search"
          autoComplete="off"
          spellCheck={false}
          maxLength={100}
          aria-label="Find in this video"
          placeholder={
            shown.length && said.length
              ? "Find anything said or shown"
              : shown.length
                ? "Find anything shown on screen"
                : "Find anything said"
          }
          value={query}
          onChange={(event) => onQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && matches[0]) onShow(matches[0].at);
            if (event.key === "Escape") onQuery("");
          }}
          className="h-11 w-full rounded-control bg-canvas pr-12 pl-10 text-base ring-1 ring-inset ring-control-line transition-shadow duration-(--dur-fast) placeholder:text-text-2 hover:ring-text-2 focus:ring-2 focus:ring-text focus:outline-none sm:text-body"
        />
        {query && (
          <button
            type="button"
            onClick={() => onQuery("")}
            aria-label="Clear"
            className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-control text-text-2 hover:text-text"
          >
            <XIcon aria-hidden size={16} />
          </button>
        )}
      </div>
      <p role="status" className="sr-only">
        {wanted && (matches.length === 1 ? "1 match" : `${matches.length} matches`)}
      </p>
      {wanted &&
        (matches.length ? (
          <ol aria-label="Matches" className="-mx-2 mt-2 max-h-[min(16.5rem,36dvh)] lg:max-h-[min(16.5rem,24dvh)] overflow-y-auto overscroll-contain">
            {matches.map((match, index) => {
              const Icon = match.shown ? ScanIcon : ClosedCaptioningIcon;
              return (
                <li key={index}>
                  <button
                    type="button"
                    onClick={() => onShow(match.at)}
                    className="flex min-h-11 w-full items-center gap-4 rounded-control px-3 py-2 text-left hover:bg-raised"
                  >
                    <span className="font-mono text-small text-text-2 tabular-nums">{clock(match.at)}</span>
                    <span className="min-w-0 flex-1 truncate text-text-2">
                      <Marked text={match.text} wanted={wanted} />
                    </span>
                    <span className="flex shrink-0 items-center gap-1.5 text-small font-normal text-text-2">
                      <Icon aria-hidden size={14} />
                      {match.shown ? "Shown" : "Said"}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        ) : (
          <p className="mt-3 text-text-2">Nothing in this video matches “{wanted}”.</p>
        ))}
    </search>
  );
}

/** The match in white, with enough before it to make sense. */
function Marked({ text, wanted }: { text: string; wanted: string }) {
  const at = text.toLowerCase().indexOf(wanted.toLowerCase());
  const from = at > 40 ? at - 24 : 0;
  return (
    <>
      {from > 0 && "…"}
      {text.slice(from, at)}
      <mark className="bg-transparent font-medium text-text">{text.slice(at, at + wanted.length)}</mark>
      {text.slice(at + wanted.length)}
    </>
  );
}
