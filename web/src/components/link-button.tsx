import Link from "next/link";
import type { ComponentProps } from "react";
import { shape, variants } from "./button";

type LinkButtonProps = ComponentProps<typeof Link> & { variant?: keyof typeof variants };

export function LinkButton({ variant = "secondary", className = "", ...props }: LinkButtonProps) {
  return <Link className={`${shape} ${variants[variant]} ${className}`} {...props} />;
}
