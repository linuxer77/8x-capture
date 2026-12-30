import type { ComponentProps } from "react";

const variants = {
  primary: "bg-action text-on-action hover:bg-[#e4e4e6]",
  secondary: "bg-raised text-text ring-1 ring-inset ring-line-strong hover:bg-[#222226]",
};

type ButtonProps = ComponentProps<"button"> & { variant?: keyof typeof variants };

export function Button({ variant = "secondary", className = "", ...props }: ButtonProps) {
  return (
    <button
      type="button"
      className={`press inline-flex h-10 items-center justify-center gap-2 rounded-control px-4 text-body font-medium whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-60 aria-disabled:cursor-default aria-disabled:opacity-60 pointer-coarse:h-11 ${variants[variant]} ${className}`}
      {...props}
    />
  );
}
