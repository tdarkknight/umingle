import * as React from "react";
import { cn } from "@/lib/utils";

const tones = {
  error: "border-danger/40 bg-danger/10 text-red-200",
  success: "border-success/40 bg-success/10 text-green-200",
  info: "border-accent/40 bg-accent/10 text-sky-200",
  warning: "border-warning/40 bg-warning/10 text-amber-200",
} as const;

export function Alert({ tone = "info", className, ...props }: React.ComponentProps<"div"> & { tone?: keyof typeof tones }) {
  return <div role={tone === "error" ? "alert" : "status"} className={cn("rounded-xl border px-4 py-3 text-sm", tones[tone], className)} {...props} />;
}
