import { notFound } from "next/navigation";
import { forecastEnabled } from "@/lib/features";
import { requireBakery } from "@/lib/session";
import { bakeryForecast } from "@/lib/services/forecast";
import { ForecastCard } from "@/components/forecast/forecast-card";

export const dynamic = "force-dynamic";
export const metadata = { title: "Prévision" };

export default async function ForecastPage() {
  if (!forecastEnabled()) notFound();
  const user = await requireBakery();
  const f = await bakeryForecast(user.bakeryId);
  return (
    <div className="space-y-5 lg:space-y-8">
      <h1 className="text-2xl font-bold">Prévision</h1>
      <ForecastCard f={f} />
    </div>
  );
}
