import type { ReactNode } from "react";

/** A panel of quiet lines: what it is on the left, what it's set to on the right. */
export function Facts({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section aria-label={label} className="card grid px-4 py-2">
      {children}
    </section>
  );
}

export function Fact({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="flex min-h-10 items-center justify-between gap-4">
      <span aria-hidden className="shrink-0 text-text-2">
        {name}
      </span>
      <div className="flex min-w-0 items-center gap-2 text-right">{children}</div>
    </div>
  );
}
