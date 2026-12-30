import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

type BlankProps = { icon: LucideIcon; title: string; children: ReactNode; action?: ReactNode };

/** A panel with nothing in it yet: what goes here, and the one thing to do. */
export function Blank({ icon: Icon, title, children, action }: BlankProps) {
  return (
    <div className="-m-5 grid flex-1 shrink-0 place-content-center justify-items-center px-8 py-12 text-center">
      <span className="prism-rim grid size-12 place-items-center rounded-panel bg-canvas">
        <Icon aria-hidden size={20} strokeWidth={1.5} />
      </span>
      <h3 className="mt-5 text-title-3">{title}</h3>
      <div className="mt-2 max-w-[42ch] text-text-2">{children}</div>
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}
