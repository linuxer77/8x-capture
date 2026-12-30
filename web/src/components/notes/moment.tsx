import { clock } from "@/lib/format";

type MomentProps = { ms: number; onSeek: (ms: number) => void };

export function Moment({ ms, onSeek }: MomentProps) {
  return (
    <button
      type="button"
      onClick={() => onSeek(ms)}
      aria-label={`Go to ${clock(ms)}`}
      className="press inline-flex h-7 items-center rounded-small bg-raised px-2 font-mono text-small tabular-nums ring-1 ring-inset ring-line-strong hover:bg-line-strong pointer-coarse:h-11 pointer-coarse:px-3"
    >
      {clock(ms)}
    </button>
  );
}
