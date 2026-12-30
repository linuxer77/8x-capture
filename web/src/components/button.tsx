import type { ComponentProps } from "react";

export const variants = {
  primary: "bg-action text-on-action hover:bg-[#e4e4e6]",
  secondary: "bg-raised text-text ring-1 ring-inset ring-line-strong hover:bg-[#222226]",
  /** Only for the header's one button. */
  prism: "prism-outline text-on-action",
  /** Dark, with the same edge: the one thing to do in a panel. */
  glass: "prism-dark text-text",
  quiet: "text-text hover:bg-surface",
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
