import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

/** Boutons arrondis, légers ; grandes tailles pour l'usage en boutique */
export const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 rounded-full font-semibold transition-[transform,background-color,border-color,color] duration-300 ease-[var(--ease-soft)] active:scale-[0.97] disabled:pointer-events-none disabled:opacity-40 select-none",
  {
    variants: {
      variant: {
        default: "bg-ink text-white hover:bg-stone-800",
        secondary: "bg-stone-100 text-ink hover:bg-stone-200",
        outline: "border border-stone-300 bg-white text-ink hover:border-ink",
        ghost: "text-soft hover:bg-stone-100 hover:text-ink",
        success: "bg-ok text-white hover:bg-[#4b7845]",
        danger: "bg-accent text-white hover:bg-[#ad5524]",
      },
      size: {
        sm: "h-9 px-4 text-sm",
        md: "h-11 px-5 text-sm",
        lg: "h-13 px-6 text-base",
        xl: "h-14 px-7 text-base",
        icon: "h-10 w-10",
      },
    },
    defaultVariants: { variant: "default", size: "md" },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => (
    <button ref={ref} className={cn(buttonVariants({ variant, size }), className)} {...props} />
  ),
);
Button.displayName = "Button";
