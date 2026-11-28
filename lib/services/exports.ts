import "server-only";
import { prisma } from "@/lib/db";
import { dateToDay, dayToDate, TZ } from "@/lib/domain/time";
import { CATEGORY_LABELS, DESTINATION_TYPE_LABELS, STOP_STATUS_LABELS } from "@/lib/domain/types";
import type { CsvValue } from "@/lib/domain/csv";

export interface CollectionFilter {
  from: string;
  to: string;
  bakeryId?: string | null;
}

export interface CollectionRow {
  id: string;
  day: string;
  bakery: string;
  address: string;
  collector: string;
  status: string;
  category: string | null;
  estimatedKg: number | null;
  actualKg: number;
  mode: "Don" | "Vente" | null;
  unitPriceCents: number | null;
  totalPriceCents: number | null;
  destination: string | null;
  destinationType: string | null;
  collectedAt: Date | null;
  temperatureC: number | null;
  visualCheckOk: boolean | null;
  notes: string | null;
}

/** Arrêts réalisés (collectés ou rien/fermé) avec leurs pesées, pour le tableau et l'export */
export async function collectionRows(f: CollectionFilter): Promise<CollectionRow[]> {
  const stops = await prisma.pickupStop.findMany({
    where: {
      status: { in: ["COLLECTE", "ABSENT"] },
      ...(f.bakeryId ? { bakeryId: f.bakeryId } : {}),
      route: { date: { gte: dayToDate(f.from), lte: dayToDate(f.to) } },
    },
    include: {
      bakery: true,
      route: { include: { collector: { include: { user: { select: { name: true } } } } } },
      collections: { include: { destination: true }, orderBy: { category: "asc" } },
    },
    orderBy: [{ route: { date: "asc" } }, { order: "asc" }],
  });
  const declarations = await prisma.pickupDeclaration.findMany({
    where: { date: { gte: dayToDate(f.from), lte: dayToDate(f.to) }, ...(f.bakeryId ? { bakeryId: f.bakeryId } : {}), category: { not: null } },
  });
  const decl = new Map(declarations.map((d) => [`${d.bakeryId}|${dateToDay(d.date)}|${d.category}`, d]));

  return stops.flatMap((s): CollectionRow[] => {
    const day = dateToDay(s.route.date);
    const common = {
      day,
      bakery: s.bakery.name,
      address: `${s.bakery.address}, ${s.bakery.postalCode} ${s.bakery.city}`,
      collector: s.route.collector.user.name,
      status: STOP_STATUS_LABELS[s.status],
      collectedAt: s.collectedAt,
      temperatureC: s.temperatureC,
      visualCheckOk: s.visualCheckOk,
      notes: s.notes,
    };
    if (s.collections.length === 0)
      return [{ ...common, id: s.id, category: null, estimatedKg: null, actualKg: 0, mode: null, unitPriceCents: null, totalPriceCents: null, destination: null, destinationType: null }];
    return s.collections.map((c) => {
      const d = decl.get(`${s.bakeryId}|${day}|${c.category}`);
      return {
      ...common,
      id: c.id,
      category: CATEGORY_LABELS[c.category],
      estimatedKg: d?.estimatedKg ?? null,
      actualKg: c.actualWeightKg,
      mode: d ? (d.mode === "VENTE" ? ("Vente" as const) : ("Don" as const)) : null,
      unitPriceCents: d?.mode === "VENTE" ? d.unitPriceCents : null,
      totalPriceCents: d?.mode === "VENTE" ? d.totalPriceCents : null,
      destination: c.destination?.name ?? null,
      destinationType: c.destination ? DESTINATION_TYPE_LABELS[c.destination.type] : null,
      };
    });
  });
}

export const CSV_HEADER = [
  "Date", "Boulangerie", "Adresse", "Collecteur", "Statut", "Catégorie", "Poids estimé (kg)", "Poids réel (kg)",
  "Don ou vente", "Prix unitaire (€)", "Montant (€)",
  "Destination", "Type de destination", "Heure d'enlèvement", "Température (°C)", "Contrôle visuel conforme", "Note",
];

export function toCsvRow(r: CollectionRow): CsvValue[] {
  return [
    r.day, r.bakery, r.address, r.collector, r.status, r.category, r.estimatedKg, r.actualKg,
    r.mode, r.unitPriceCents !== null ? r.unitPriceCents / 100 : null, r.totalPriceCents !== null ? r.totalPriceCents / 100 : null,
    r.destination, r.destinationType,
    r.collectedAt ? new Intl.DateTimeFormat("fr-FR", { timeZone: TZ, hour: "2-digit", minute: "2-digit" }).format(r.collectedAt) : null,
    r.temperatureC, r.visualCheckOk, r.notes,
  ];
}

