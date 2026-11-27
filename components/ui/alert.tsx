import * as React from "react";
import { cn } from "@/lib/utils";

const styles = {
  info: "bg-stone-100 text-ink",
  warning: "bg-chip text-chip-ink",
  danger: "bg-[#f8e4da] text-[#7a3412]",
  success: "bg-[#e8f1e5] text-[#2f5529]",
};

export function Alert({
  variant = "info",
  className,
  ...p
}: React.HTMLAttributes<HTMLDivElement> & { variant?: keyof typeof styles }) {
  return (
    <div
      role={variant === "danger" || variant === "warning" ? "alert" : "status"}
      className={cn("rounded-2xl px-4 py-3 text-sm font-medium", styles[variant], className)}
      {...p}
    />
  );
}
