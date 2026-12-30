import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils/cn";

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("min-w-0 rounded-[28px] border border-beauty-border/70 bg-beauty-elevated/90 p-5 shadow-beauty-soft backdrop-blur", className)}
      {...props}
    />
  );
}
