import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium", {
  variants: {
    variant: {
      default: "bg-white/[0.06] text-muted border border-white/10",
      primary: "bg-primary/15 text-violet-300 border border-primary/30",
      accent: "bg-accent/15 text-sky-300 border border-accent/30",
      success: "bg-success/15 text-green-300 border border-success/30",
      warning: "bg-warning/15 text-amber-300 border border-warning/30",
      danger: "bg-danger/15 text-red-300 border border-danger/30",
    },
  },
  defaultVariants: { variant: "default" },
});

export function Badge({ className, variant, ...props }: React.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
