import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full text-sm font-semibold transition-all duration-200 disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary: "btn-shine bg-brand-gradient text-white shadow-[0_8px_30px_-6px_rgb(139_92_246_/_0.6)] hover:-translate-y-0.5 hover:shadow-[0_12px_40px_-6px_rgb(99_102_241_/_0.75)] active:translate-y-0 active:scale-[0.98]",
        secondary: "bg-white/[0.06] text-fg border border-white/10 backdrop-blur hover:bg-white/[0.1] hover:border-white/20",
        ghost: "text-muted hover:text-fg hover:bg-white/[0.06]",
        danger: "bg-gradient-to-r from-rose-500 to-red-600 text-white shadow-[0_8px_30px_-8px_rgb(239_68_68_/_0.6)] hover:brightness-110",
        outline: "border border-white/12 text-fg hover:border-primary/60 hover:bg-primary/10",
      },
      size: {
        sm: "h-9 px-4 text-xs",
        md: "h-11 px-5",
        lg: "h-13 px-7 text-base",
        icon: "size-11",
      },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

export type ButtonProps = React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & { asChild?: boolean };

export function Button({ className, variant, size, asChild = false, ...props }: ButtonProps) {
  const Comp = asChild ? Slot : "button";
  return <Comp className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}

export { buttonVariants };
