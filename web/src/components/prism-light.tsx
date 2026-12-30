type PrismLightProps = {
  /** Each is a picture of white light split by glass, traced ray by ray. */
  kind: "beam" | "pool" | "fan";
  /** Where it falls. Its parent decides what it is measured from. */
  className: string;
};

/** Light a prism throws on the page. Decoration: always behind the content, never in the way. */
export function PrismLight({ kind, className }: PrismLightProps) {
  return (
    <span aria-hidden className={`prism-light ${className}`} style={{ backgroundImage: `url(/light/${kind}.webp)` }} />
  );
}

/** Colours leaving one point on both sides, as they leave the glass X. Placed by that point. `--long` is their length. */
export function SplitLight({ className }: { className: string }) {
  return (
    <span aria-hidden className={`pointer-events-none absolute size-0 ${className}`}>
      <PrismLight kind="beam" className="prism-ray rotate-[15deg]" />
      <PrismLight kind="beam" className="prism-ray rotate-[195deg]" />
    </span>
  );
}
