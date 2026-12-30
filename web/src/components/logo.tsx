import Image from "next/image";
import Link from "next/link";

export function Logo() {
  return (
    <Link href="/" className="inline-block rounded-small" aria-label="8x Capture, home">
      <Image src="/logo.svg" alt="" width={144} height={31} priority unoptimized />
    </Link>
  );
}
