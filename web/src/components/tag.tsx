import { tintOf } from "@/lib/tint";

/** A part of a project, in its own quiet colour. */
export function Tag({ children }: { children: string }) {
  return <span className={`rounded-small px-1.5 py-px text-[0.75rem] font-medium wrap-anywhere ${tintOf(children)}`}>{children}</span>;
}
