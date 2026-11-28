import { requireBakery } from "@/lib/session";
import { prisma } from "@/lib/db";
import { upcomingClosures } from "@/lib/services/closures";
import { dateToDay, formatDayLong, parisDay } from "@/lib/domain/time";
import { ClosureForm, RemoveClosure } from "./closure-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Fermetures" };

const DAYS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];

export default async function ClosuresPage() {
  const user = await requireBakery();
  const [bakery, closures] = await Promise.all([
    prisma.bakery.findUniqueOrThrow({ where: { id: user.bakeryId }, select: { closedDays: true, declarationCutoff: true } }),
    upcomingClosures(user.bakeryId),
  ]);
  return (
    <div className="space-y-8 lg:grid lg:grid-cols-2 lg:gap-16 lg:space-y-0">
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold tracking-tight">Fermetures</h1>
        <p className="text-sm text-soft">
          Jours de fermeture habituels :{" "}
          <strong className="text-ink">{bakery.closedDays.length ? bakery.closedDays.map((d) => DAYS[d]).join(", ") : "aucun"}</strong>
          {" "}(modifiables par l&apos;administration).
        </p>
        <p className="text-sm text-soft">
          Indiquez ici une fermeture exceptionnelle : vous ne recevez pas de rappel et le collecteur ne passe pas.
          Pour aujourd&apos;hui, c&apos;est possible jusqu&apos;à {bakery.declarationCutoff.replace(":", " h ")}.
        </p>
        <ClosureForm today={parisDay()} />
      </div>
      <div>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-[0.08em] text-mute">Fermetures exceptionnelles à venir</h2>
        {closures.length === 0 ? (
          <p className="text-sm text-soft">Aucune.</p>
        ) : (
          <ul className="divide-y divide-line rounded-2xl border border-line bg-white">
            {closures.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                <span>
                  <strong className="first-letter:uppercase">{formatDayLong(dateToDay(c.date))}</strong>
                  {c.reason && <span className="text-soft"> · {c.reason}</span>}
                </span>
                <RemoveClosure id={c.id} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
