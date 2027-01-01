import { Initials } from "./initials";

/** A few people, overlapping. The names are said elsewhere. */
export function Faces({ names, total }: { names: string[]; total: number }) {
  const shown = names.slice(0, 4);
  return (
    <span aria-hidden className="flex shrink-0 -space-x-1.5">
      {shown.map((name, index) => (
        <span key={index} className="rounded-full bg-canvas ring-2 ring-canvas">
          <Initials small name={name} />
        </span>
      ))}
      {total > shown.length && (
        <span className="grid size-6 place-items-center rounded-full bg-raised font-mono text-[0.5625rem] text-text-2 ring-2 ring-canvas">
          +{total - shown.length}
        </span>
      )}
    </span>
  );
}
