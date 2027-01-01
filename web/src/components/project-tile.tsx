import { tintOf } from "@/lib/tint";

/** A project's first letter in its own colour. Decoration: the name is always beside it. */
export function ProjectTile({ slug, name, small }: { slug: string; name: string; small?: boolean }) {
  return (
    <span
      aria-hidden
      className={`grid shrink-0 place-items-center font-semibold uppercase [--tint-strength:45%] ${tintOf(slug)} ${
        small ? "size-5 rounded-[0.3125rem] text-[0.6875rem]" : "size-8 rounded-[0.5rem] text-small"
      }`}
    >
      {[...name.trim()][0]}
    </span>
  );
}
