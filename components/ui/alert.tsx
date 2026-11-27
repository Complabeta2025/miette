import * as React from "react";
import { cn } from "@/lib/utils";

const styles = {
  info: "border-blue-300 bg-blue-50 text-blue-950",
  warning: "border-amber-400 bg-amber-50 text-amber-950",
  danger: "border-red-400 bg-red-50 text-red-950",
  success: "border-green-400 bg-green-50 text-green-950",
};

export function Alert({
  variant = "info",
  className,
  ...p
}: React.HTMLAttributes<HTMLDivElement> & { variant?: keyof typeof styles }) {
  return (
    <div
      role={variant === "danger" || variant === "warning" ? "alert" : "status"}
      className={cn("rounded-xl border-2 p-3 text-sm font-medium", styles[variant], className)}
      {...p}
    />
  );
}
