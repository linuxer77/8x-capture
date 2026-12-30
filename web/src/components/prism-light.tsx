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

/** The light at the top of every page inside the app. */
export function PageLight() {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[640px] overflow-clip mask-b-from-30% mix-blend-lighten"
    >
      <PrismLight
        kind="fan"
        className="-top-52 -right-72 h-[760px] w-[1350px] -scale-x-100 opacity-34 max-sm:-top-40 max-sm:-right-80 max-sm:h-[520px] max-sm:w-[920px]"
      />
      <PrismLight kind="beam" className="-top-64 -left-96 h-[600px] w-[1060px] opacity-20 max-sm:hidden" />
    </div>
  );
}
