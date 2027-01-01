import type { Icon as IconType } from "@phosphor-icons/react";
import type { ReactNode } from "react";

type BlankProps = { icon: IconType; title: string; children: ReactNode; action?: ReactNode };

/** Nothing here yet: what goes here, and the one thing to do. The picture is a marker on a recording's timeline. */
export function Blank({ icon: Icon, title, children, action }: BlankProps) {
  return (
    <div className="grid flex-1 shrink-0 place-content-center justify-items-center px-3 py-12 text-center">
      <span aria-hidden className="relative grid w-48 place-items-center">
        <span className="absolute inset-x-0 h-1 rounded-full bg-linear-to-r from-transparent via-text-3 via-50% to-raised to-50% mask-r-from-60%" />
        <span className="relative grid size-11 place-items-center rounded-full bg-raised ring-1 ring-line-strong">
          <Icon size={20} weight="duotone" />
        </span>
      </span>
      <h2 className="mt-5 text-title-3">{title}</h2>
      <div className="mt-1.5 max-w-[46ch] text-text-2">{children}</div>
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}
