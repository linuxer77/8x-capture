import { tintOf } from "@/lib/tint";

/** The first letters of the first and last name. Decoration: the name itself is always nearby. */
export function Initials({ name, small }: { name: string; small?: boolean }) {
  const words = name.trim().split(/\s+/);
  const letters = [words[0], ...(words.length > 1 ? [words[words.length - 1]] : [])].map((word) => [...word][0] ?? "");
  return (
    <span
      aria-hidden
      className={`grid shrink-0 place-items-center rounded-full font-semibold uppercase [--tint-strength:45%] ${tintOf(name)} ${
        small ? "size-6 text-[0.5625rem]" : "size-8 text-[0.6875rem]"
      }`}
    >
      {letters.join("")}
    </span>
  );
}
