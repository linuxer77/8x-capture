/** The first letters of the first and last name. Decoration: the name itself is always nearby. */
export function Initials({ name, large }: { name: string; large?: boolean }) {
  const words = name.trim().split(/\s+/);
  const letters = [words[0], ...(words.length > 1 ? [words[words.length - 1]] : [])].map((word) => [...word][0] ?? "");
  return (
    <span
      aria-hidden
      className={`grid shrink-0 place-items-center rounded-full bg-raised font-semibold text-text uppercase ring-1 ring-inset ring-line-strong ${
        large ? "size-16 text-title-2 sm:size-20" : "size-8 text-[0.6875rem]"
      }`}
    >
      {letters.join("")}
    </span>
  );
}
