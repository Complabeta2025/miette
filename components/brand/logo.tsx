import { BRAND } from "@/lib/brand";
import { cn } from "@/lib/utils";

/** Logo : deux miettes (croûte et mie) suivies du nom en minuscules */
export function Logo({ className, size = "md" }: { className?: string; size?: "md" | "lg" }) {
  const dot = size === "lg" ? "h-3 w-3" : "h-2.5 w-2.5";
  return (
    <span className={cn("inline-flex items-center gap-2.5 font-bold tracking-tight text-ink", size === "lg" ? "text-xl" : "text-base", className)}>
      <span className="inline-flex gap-1" aria-hidden>
        <span className={cn("rounded-full bg-accent", dot)} />
        <span className={cn("rounded-full bg-[#E9B26B]", dot)} />
      </span>
      {BRAND.wordmark}
    </span>
  );
}
