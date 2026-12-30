import { Initials } from "./initials";

/** A few people, overlapping. The names are said elsewhere. */
export function Faces({ names, total }: { names: string[]; total: number }) {
  const shown = names.slice(0, 4);
  return (
    <span aria-hidden className="flex shrink-0 -space-x-2">
      {shown.map((name, index) => (
        <span key={index} className="rounded-full ring-2 ring-surface">
          <Initials name={name} />
        </span>
      ))}
      {total > shown.length && (
        <span className="grid size-8 place-items-center rounded-full bg-raised font-mono text-[0.6875rem] text-text-2 ring-2 ring-surface">
          +{total - shown.length}
        </span>
      )}
    </span>
  );
}
