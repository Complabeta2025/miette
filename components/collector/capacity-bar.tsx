import { formatKg } from "@/lib/domain/conversion";
import { Alert } from "@/components/ui/alert";

export function CapacityBar({ kg, capacity, label = "Charge estimée" }: { kg: number; capacity: number; label?: string }) {
  const pct = Math.min(100, Math.round((kg / capacity) * 100));
  const over = kg > capacity;
  return (
    <div>
      <div className="flex justify-between text-sm font-semibold">
        <span>{label}</span>
        <span>
          {formatKg(kg)} / {formatKg(capacity)}
        </span>
      </div>
      <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-stone-100" role="meter" aria-valuemin={0} aria-valuemax={capacity} aria-valuenow={kg} aria-label={label}>
        <div className={`h-full rounded-full transition-[width] duration-700 ${over ? "bg-[#b4441f]" : pct > 85 ? "bg-accent" : "bg-ok"}`} style={{ width: `${pct}%` }} />
      </div>
      {over && (
        <Alert variant="danger" className="mt-2">
          Capacité dépassée de {formatKg(Math.round((kg - capacity) * 10) / 10)} : prévoir un second passage ou un autre véhicule.
        </Alert>
      )}
    </div>
  );
}
