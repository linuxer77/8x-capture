import Image from "next/image";
import { Logo } from "@/components/logo";
import { SplitLight } from "@/components/prism-light";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid flex-1 lg:grid-cols-[minmax(480px,2fr)_3fr]">
      <div className="px-6 sm:px-10">
        <div className="flex h-16 items-center sm:h-20">
          <Logo />
        </div>
        {/* Placed from the top, so the form stays still when errors appear. */}
        <main className="mx-auto w-full max-w-[360px] pt-[clamp(2rem,11vh,8rem)] pb-16">
          {children}
        </main>
      </div>
      <div aria-hidden className="relative hidden overflow-hidden mask-l-from-70% mix-blend-lighten lg:block">
        <SplitLight className="top-1/2 left-1/2 opacity-80 [--long:52vw]" />
        {/* Lighten drops the picture's black background into ours. */}
        <Image
          src="/glass-x.webp"
          alt=""
          fill
          priority
          sizes="(min-width: 1024px) 60vw, 1px"
          className="mask-b-from-60% mask-b-to-78% object-contain mix-blend-lighten"
        />
      </div>
    </div>
  );
}
