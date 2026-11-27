import * as React from "react";
import { cn } from "@/lib/utils";

const field =
  "w-full rounded-xl border border-stone-300 bg-white px-3.5 text-[15px] text-ink placeholder:text-mute transition-colors duration-300 focus:border-ink focus:outline-none";

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...p }, ref) => <input ref={ref} className={cn(field, "h-12", className)} {...p} />,
);
Input.displayName = "Input";

/** Champ souligné, pour les écrans aérés (connexion) */
export const LineInput = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...p }, ref) => (
    <input
      ref={ref}
      className={cn(
        "h-12 w-full border-0 border-b border-stone-300 bg-transparent px-0 text-[15px] text-ink placeholder:text-mute transition-colors duration-300 focus:border-ink focus:outline-none focus-visible:outline-none",
        className,
      )}
      {...p}
    />
  ),
);
LineInput.displayName = "LineInput";

export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
  ({ className, ...p }, ref) => <textarea ref={ref} className={cn(field, "min-h-24 py-3", className)} {...p} />,
);
Textarea.displayName = "Textarea";

export const Select = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(
  ({ className, ...p }, ref) => <select ref={ref} className={cn(field, "h-12", className)} {...p} />,
);
Select.displayName = "Select";

export function Label({ className, ...p }: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return <label className={cn("mb-1.5 block text-xs font-semibold uppercase tracking-[0.06em] text-soft", className)} {...p} />;
}
