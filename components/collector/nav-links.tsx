import { googleMapsUrl, wazeUrl } from "@/lib/domain/routing";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function NavLinks({ lat, lng, mode, className }: { lat: number; lng: number; mode: "bicycling" | "driving"; className?: string }) {
  return (
    <div className={cn("flex gap-2", className)}>
      <a className={buttonVariants({ variant: "outline", size: "sm" })} href={googleMapsUrl({ lat, lng }, mode)} target="_blank" rel="noopener noreferrer">
        Google Maps
      </a>
      <a className={buttonVariants({ variant: "outline", size: "sm" })} href={wazeUrl({ lat, lng })} target="_blank" rel="noopener noreferrer">
        Waze
      </a>
    </div>
  );
}
