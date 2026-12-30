import Image from "next/image";
import Link from "next/link";

export function Logo() {
  return (
    <Link href="/" className="block shrink-0 rounded-small" aria-label="8x Capture, home">
      <Image src="/logo.svg" alt="" width={144} height={31} priority unoptimized className="w-36" />
    </Link>
  );
}
