import type { Icon as IconType } from "@phosphor-icons/react";
import type { ReactNode } from "react";

type PageHeadProps = { icon: IconType; title: string; /** One sentence under it. */ about?: string; children?: ReactNode };

/** The top of every main page: what it is, and the one thing to do there. */
export function PageHead({ icon: Icon, title, about, children }: PageHeadProps) {
  return (
    <div className="mb-6">
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <h1 className="page-title flex items-center gap-3">
          <Icon aria-hidden weight="duotone" className="size-7 shrink-0 text-text-2" />
          {title}
        </h1>
        {children}
      </div>
      {about && <p className="mt-1 max-w-[62ch] text-text-2">{about}</p>}
    </div>
  );
}
