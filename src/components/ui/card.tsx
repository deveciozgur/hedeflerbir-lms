import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/**
 * Elevated surface: opaque white with an xs shadow in light, zinc-900/40 over a blur without shadow in dark.
 * The hairline border firms up on hover (zinc-300 / zinc-700).
 */
export const surfaceClass =
  "rounded-xl border border-border bg-card backdrop-blur-md shadow-[0_1px_2px_var(--shadow)] transition-[border-color] duration-150 hover:border-border-strong dark:shadow-none";

export function Card({ className, ...props }: ComponentProps<"div">) {
  return <div data-slot="card" className={cn("flex flex-col gap-6 py-6 text-card-foreground", surfaceClass, className)} {...props} />;
}

export function CardHeader({ className, ...props }: ComponentProps<"div">) {
  return <div data-slot="card-header" className={cn("flex items-start justify-between gap-4 px-6", className)} {...props} />;
}

export function CardTitle({ className, ...props }: ComponentProps<"h2">) {
  return <h2 data-slot="card-title" className={cn("text-sm font-semibold leading-none tracking-tight", className)} {...props} />;
}

export function CardDescription({ className, ...props }: ComponentProps<"p">) {
  return <p data-slot="card-description" className={cn("mt-2 text-sm text-muted-foreground", className)} {...props} />;
}

export function CardContent({ className, ...props }: ComponentProps<"div">) {
  return <div data-slot="card-content" className={cn("px-6", className)} {...props} />;
}

