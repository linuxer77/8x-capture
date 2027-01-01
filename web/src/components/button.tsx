import type { ComponentProps } from "react";

export const variants = {
  primary: "bg-action text-on-action hover:bg-[#e4e4e6]",
  secondary: "bg-raised text-text ring-1 ring-inset ring-line-strong hover:bg-[#222226]",
  /** Only for the header's one button. */
  prism: "prism-outline text-on-action",
  quiet: "text-text hover:bg-surface",
  /** An icon that waits beside something, without an edge. */
  bare: "w-9! h-9! px-0! text-text-2 hover:bg-raised hover:text-text pointer-coarse:w-11! pointer-coarse:h-11!",
  danger: "bg-raised text-danger ring-1 ring-inset ring-line-strong hover:bg-[#222226]",
  icon: "w-10 bg-raised px-0! text-text ring-1 ring-inset ring-line-strong hover:bg-[#222226] pointer-coarse:w-11",
};

type ButtonProps = ComponentProps<"button"> & { variant?: keyof typeof variants };

export const shape =
  "press inline-flex h-10 items-center justify-center gap-2 rounded-control px-4 text-body font-medium whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-60 aria-disabled:cursor-default aria-disabled:opacity-60 pointer-coarse:h-11";

export function Button({ variant = "secondary", className = "", ...props }: ButtonProps) {
  return (
    <button
      type="button"
      className={`${shape} ${variants[variant]} ${className}`}
      {...props}
    />
  );
}
