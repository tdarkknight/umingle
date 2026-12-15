import * as React from "react";
import { cn } from "@/lib/utils";

export function Input({ className, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      className={cn(
        "h-11 w-full rounded-xl border border-white/10 bg-white/[0.04] px-3.5 text-sm text-fg placeholder:text-muted/70 transition-colors focus:border-primary/70 focus:bg-white/[0.06] focus:ring-4 focus:ring-primary/15 focus:outline-none aria-[invalid=true]:border-danger disabled:opacity-50 [color-scheme:dark]",
        className,
      )}
      {...props}
    />
  );
}

export function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      className={cn(
        "min-h-20 w-full rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5 text-sm text-fg placeholder:text-muted/70 focus:border-primary/70 focus:bg-white/[0.06] focus:ring-4 focus:ring-primary/15 focus:outline-none aria-[invalid=true]:border-danger",
        className,
      )}
      {...props}
    />
  );
}
