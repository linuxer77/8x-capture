import Image from "next/image";

export function LoadingMark() {
  return (
    <div role="status" className="appear-late">
      <Image src="/loading.svg" alt="" width={54} height={33} unoptimized />
      <span className="sr-only">Loading…</span>
    </div>
  );
}
