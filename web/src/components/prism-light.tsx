/** White light split by glass, traced ray by ray. */
const beam = { backgroundImage: "url(/light/beam.webp)" };

/** Colours leaving one point on both sides, as they leave the glass X. Placed by that point. `--long` is their length. */
export function SplitLight({ className }: { className: string }) {
  return (
    <span aria-hidden className={`pointer-events-none absolute size-0 ${className}`}>
      <span className="prism-light prism-ray rotate-[15deg]" style={beam} />
      <span className="prism-light prism-ray rotate-[195deg]" style={beam} />
    </span>
  );
}
