import { getSettings } from "@/lib/services/settings";
import { PageTitle } from "@/components/admin/page-title";
import { Card, CardContent } from "@/components/ui/card";
import { BakeryForm } from "../bakery-form";

export const metadata = { title: "Nouvelle boulangerie" };

export default async function NewBakery() {
  const s = await getSettings();
  return (
    <div>
      <PageTitle title="Nouvelle boulangerie" />
      <Card>
        <CardContent className="pt-4">
          <BakeryForm
            values={{ name: "", address: "", postalCode: "750", city: "Paris", lat: s.depotLat, lng: s.depotLng, contactName: null, phone: null, email: null, pickupWindowStart: "17:30", pickupWindowEnd: "19:30", declarationCutoff: "17:00", closedDays: [], avgDailyProductionKg: null }}
          />
        </CardContent>
      </Card>
    </div>
  );
}
