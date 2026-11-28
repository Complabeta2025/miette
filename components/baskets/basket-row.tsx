import { Plate } from "@/components/brand/category-hero";
import { Badge } from "@/components/ui/badge";
import { basketCategory, basketStatus } from "@/lib/domain/baskets";
import { formatDateTime } from "@/lib/domain/time";
import { formatEuros } from "@/lib/domain/pricing";
import { PRODUCT_VISUALS } from "@/lib/products";

export const basketStatusVariant = { DISPONIBLE: "success", RESERVE: "warning", RECUPERE: "info", RETIRE: "default" } as const;

export interface BasketRowData {
  title: string;
  contents: string;
  quantity: string;
  priceCents: number;
  pickupStart: Date | string;
  pickupEnd: Date | string;
  status: keyof typeof basketStatusVariant;
  pickerName?: string | null;
}

/** Carte d'un panier chez la boulangerie : assiette, nom, quantité et prix, créneau, statut ; les actions s'ajoutent en enfants */
export function BasketRow({ basket, now = new Date(), children }: { basket: BasketRowData; now?: Date; children?: React.ReactNode }) {
  const start = new Date(basket.pickupStart);
  const end = new Date(basket.pickupEnd);
  const plate = PRODUCT_VISUALS[basketCategory(`${basket.title} ${basket.contents} ${basket.quantity}`)].image;
  return (
    <div className="flex gap-4">
      <Plate src={plate} className="h-16 w-16 shrink-0" />
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-base font-bold leading-snug">{basket.title}</h3>
          <Badge variant={basketStatusVariant[basket.status]}>{basketStatus(basket.status, end, now)}</Badge>
        </div>
        <p className="text-sm text-soft">{basket.quantity} · <b className="font-semibold text-ink">{basket.priceCents ? formatEuros(basket.priceCents) : "Don gratuit"}</b></p>
        <p className="text-xs text-mute">Retrait du {formatDateTime(start)} au {formatDateTime(end)}</p>
        {basket.pickerName && <p className="text-sm text-soft">Personne chargée du retrait · <b className="font-semibold text-ink">{basket.pickerName}</b></p>}
        {children}
      </div>
    </div>
  );
}
