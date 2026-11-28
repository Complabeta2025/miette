/**
 * Seed de démonstration — Paris 11e et limitrophes.
 * 5 boulangeries fictives, 1 collecteur en vélo-cargo, 1 admin, 4 destinations,
 * 30 jours d'historique réaliste + les déclarations et la tournée du jour.
 *
 * Usage : pnpm db:seed   (ou pnpm db:reset pour repartir de zéro)
 */
import { PrismaClient, type Category, type Prisma } from "@prisma/client";
import bcrypt from "bcryptjs";
import { addDays, dayToDate, parisDay, weekdayOfDay } from "../lib/domain/time";
import { DEFAULT_PIECE_TO_KG, type CategoryCode } from "../lib/domain/types";
import { toKg } from "../lib/domain/conversion";
import { lineTotalCents } from "../lib/domain/pricing";
import { placeKey } from "../lib/domain/weather";
import { planRoutes } from "../lib/domain/routing";
import { computeAuditHash, GENESIS_HASH } from "../lib/domain/audit-hash";

const prisma = new PrismaClient();
export const DEMO_PASSWORD = "miette2026";
const HISTORY_DAYS = 30;
/** Boulangeries de démo qui vendent (à prix réduit) au lieu de donner */
import { LEGAL_VERSION } from "../lib/legal";

/** Comptes de démonstration : CGU courantes déjà acceptées (les vrais comptes les acceptent à la première connexion) */
const TERMS = { termsVersion: LEGAL_VERSION, termsAcceptedAt: new Date() };

const SELLERS = ["petrin@miette.test", "oberkampf@miette.test"];

// Générateur pseudo-aléatoire déterministe (données reproductibles)
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(20261127);
const between = (a: number, b: number) => a + rand() * (b - a);
const r1 = (n: number) => Math.round(n * 10) / 10;

const DEPOT = { name: "Local Loopain", address: "Rue Saint-Maur, 75011 Paris", lat: 48.8612, lng: 2.3797 };

const BAKERIES = [
  { key: "roquette", name: "Au Fournil de la Roquette", address: "52 rue de la Roquette", postalCode: "75011", lat: 48.8556, lng: 2.3741, contactName: "Claire M.", base: 12, closedDays: [3] },
  { key: "oberkampf", name: "La Mie d'Oberkampf", address: "110 rue Oberkampf", postalCode: "75011", lat: 48.8657, lng: 2.3784, contactName: "Karim B.", base: 10, closedDays: [2] },
  { key: "petrin", name: "Maison Pétrin", address: "18 boulevard Voltaire", postalCode: "75011", lat: 48.8648, lng: 2.3682, contactName: "Sophie L.", base: 9, closedDays: [0] },
  { key: "canal", name: "Le Levain du Canal", address: "45 rue de Lancry", postalCode: "75010", lat: 48.8713, lng: 2.3607, contactName: "Thomas R.", base: 8, closedDays: [1] },
  { key: "aligre", name: "Le Pain d'Aligre", address: "8 rue d'Aligre", postalCode: "75012", lat: 48.8493, lng: 2.3782, contactName: "Nadia K.", base: 11, closedDays: [4] },
] as const;

const DESTINATIONS = [
  { key: "croute", name: "Croûte & Cie (atelier chapelure / croûtons)", type: "TRANSFORMATEUR" as const, address: "Montreuil (93)", acceptedCategories: ["PAIN"] as Category[], contact: "atelier@croute-et-cie.example" },
  { key: "paniers", name: "Les Paniers Solidaires", type: "ASSOCIATION" as const, address: "Paris 11e", acceptedCategories: ["PAIN", "VIENNOISERIE", "PATISSERIE"] as Category[], contact: "contact@paniers-solidaires.example" },
  { key: "epicerie", name: "Épicerie Partagée de Belleville", type: "ASSOCIATION" as const, address: "Paris 20e", acceptedCategories: ["PAIN", "VIENNOISERIE"] as Category[], contact: "benevoles@epicerie-belleville.example" },
  { key: "metha", name: "BioMéthane Est (méthanisation)", type: "METHANISATION" as const, address: "Seine-et-Marne (77)", acceptedCategories: ["PAIN", "VIENNOISERIE", "PATISSERIE", "AUTRE"] as Category[], contact: "collecte@biomethane-est.example" },
];

/** Multiplicateur jour de la semaine : lundi et week-end plus chargés */
const WEEKDAY_FACTOR = [1.4, 1.35, 0.9, 0.95, 1.0, 1.05, 1.3]; // dim … sam

// --- Écriture du journal d'audit (même algorithme que lib/audit.ts) ---
let lastHash = GENESIS_HASH;
const auditRows: Prisma.AuditLogCreateManyInput[] = [];
function pushAudit(at: Date, actorId: string | null, action: string, entity: string, entityId: string, payload: unknown) {
  const p = JSON.parse(JSON.stringify(payload));
  const hash = computeAuditHash(lastHash, { at: at.toISOString(), actorId, action, entity, entityId, payload: p });
  auditRows.push({ at, actorId, action, entity, entityId, payload: p, prevHash: lastHash, hash });
  lastHash = hash;
}

/** Instant UTC correspondant à HH:MM heure de Paris un jour donné (approx. heure d'hiver/été) */
function parisInstant(day: string, hm: string): Date {
  const [h, m] = hm.split(":").map(Number);
  const month = Number(day.slice(5, 7));
  const offset = month >= 4 && month <= 10 ? 2 : 1;
  const d = dayToDate(day);
  d.setUTCHours(h - offset, m, 0, 0);
  return d;
}

function splitCategories(totalKg: number): { category: CategoryCode; kg: number }[] {
  const out: { category: CategoryCode; kg: number }[] = [
    { category: "PAIN", kg: totalKg * between(0.5, 0.68) },
    { category: "VIENNOISERIE", kg: totalKg * between(0.18, 0.3) },
  ];
  if (rand() < 0.7) out.push({ category: "PATISSERIE", kg: totalKg * between(0.06, 0.15) });
  if (rand() < 0.15) out.push({ category: "AUTRE", kg: totalKg * between(0.02, 0.06) });
  return out.map((x) => ({ ...x, kg: r1(Math.max(x.kg, 0.3)) }));
}

function pickDestination(category: CategoryCode, ids: Record<string, string>): string {
  const x = rand();
  if (category === "AUTRE") return ids.metha;
  if (category === "PAIN") return x < 0.55 ? ids.croute : x < 0.8 ? ids.paniers : x < 0.93 ? ids.epicerie : ids.metha;
  if (category === "VIENNOISERIE") return x < 0.55 ? ids.paniers : x < 0.9 ? ids.epicerie : ids.metha;
  return x < 0.8 ? ids.paniers : ids.metha;
}

async function main() {
  console.log("Nettoyage…");
  // TRUNCATE contourne le trigger ligne par ligne de l'AuditLog (réservé au seed / à l'admin BDD)
  await prisma.$executeRawUnsafe(
    `TRUNCATE "Forecast","WeatherDay","PasswordResetToken","AuditLog","Collection","PickupStop","Route","PickupDeclaration","Issue","Collector","User","Bakery","Destination","Settings","BakeryClosure","RateLimitHit","EmailOutbox","EmailSuppression" RESTART IDENTITY CASCADE`,
  );

  await prisma.settings.create({
    data: {
      id: 1,
      pieceToKg: DEFAULT_PIECE_TO_KG,
      depotName: DEPOT.name,
      depotAddress: DEPOT.address,
      depotLat: DEPOT.lat,
      depotLng: DEPOT.lng,
    },
  });

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);

  const admin = await prisma.user.create({
    data: { email: "admin@miette.test", name: "Admin Loopain", role: "ADMIN", passwordHash, ...TERMS },
  });
  const collectorUser = await prisma.user.create({
    data: { email: "collecteur@miette.test", name: "Léo (collecteur)", role: "COLLECTOR", passwordHash, ...TERMS },
  });
  const collector = await prisma.collector.create({
    data: { userId: collectorUser.id, transportMode: "VELO_CARGO", capacityKg: 80 },
  });

  const destIds: Record<string, string> = {};
  for (const d of DESTINATIONS) {
    const { key, ...data } = d;
    destIds[key] = (await prisma.destination.create({ data })).id;
  }

  const bakeries: { id: string; userId: string; email: string; base: number; closedDays: readonly number[]; lat: number; lng: number; name: string }[] = [];
  for (const b of BAKERIES) {
    const { key, base, closedDays, ...data } = b;
    const bakery = await prisma.bakery.create({
      data: {
        ...data,
        closedDays: [...closedDays],
        phone: "01 00 00 00 00",
        email: `${key}@miette.test`,
        declarationCutoff: "17:00",
        pickupWindowStart: "17:30",
        pickupWindowEnd: "19:30",
      },
    });
    const u = await prisma.user.create({
      data: { email: `${key}@miette.test`, name: b.contactName, role: "BAKERY", bakeryId: bakery.id, passwordHash, ...TERMS },
    });
    bakeries.push({ id: bakery.id, userId: u.id, email: u.email, base, closedDays, lat: b.lat, lng: b.lng, name: b.name });
  }

  const today = parisDay();
  const overloadDay = addDays(today, -9); // journée chargée pour illustrer l'alerte de capacité

  // Météo de démonstration : synthétique (source « demo »), remplacée par la vraie météo dès qu'elle est disponible
  const wxByDay = new Map<string, { tempMaxC: number; precipMm: number }>();
  for (let i = HISTORY_DAYS + 2, k = 0; i >= -2; i--, k++) {
    const day = addDays(today, -i);
    const precipMm = rand() < 0.4 ? r1(between(0.5, 12)) : 0;
    const tempMaxC = r1(9 + 4 * Math.sin(k / 6) + between(-2, 2));
    wxByDay.set(day, { tempMaxC, precipMm });
  }
  const keys = [...new Set(bakeries.map((b) => placeKey(b.lat, b.lng)))];
  await prisma.weatherDay.createMany({
    data: keys.flatMap((key) =>
      [...wxByDay.entries()].map(([day, w]) => ({ placeKey: key, date: dayToDate(day), tempMaxC: w.tempMaxC, tempMinC: r1(w.tempMaxC - 5), precipMm: w.precipMm, source: "demo" })),
    ),
  });

  console.log(`Historique de ${HISTORY_DAYS} jours…`);
  for (let i = HISTORY_DAYS; i >= 0; i--) {
    const day = addDays(today, -i);
    const isToday = i === 0;
    const wd = weekdayOfDay(day);
    const date = dayToDate(day);
    const stopsInput: { id: string; lat: number; lng: number; kg: number; cats: { category: CategoryCode; kg: number }[] }[] = [];

    for (const [bi, b] of bakeries.entries()) {
      if (b.closedDays.includes(wd)) continue;
      // Aujourd'hui : une boulangerie n'a pas encore déclaré (pour la démo)
      if (isToday && bi === bakeries.length - 1) continue;
      const declaredAt = parisInstant(day, `16:${String(10 + Math.floor(rand() * 45)).padStart(2, "0")}`);

      // Quelques jours sans invendus
      if (rand() < 0.08) {
        const decl = await prisma.pickupDeclaration.create({
          data: { bakeryId: b.id, date, nothingToDeclare: true, createdById: b.userId, createdAt: declaredAt },
        });
        pushAudit(declaredAt, b.userId, "DECLARATION_RIEN", "PickupDeclaration", decl.id, { day });
        continue;
      }

      // Données fictives : un peu moins d'invendus quand il pleut ou fait froid (effet léger, bruité)
      const wx = wxByDay.get(day)!;
      const wxFactor = 1 - 0.012 * Math.min(wx.precipMm, 12) + 0.008 * (wx.tempMaxC - 10);
      let total = b.base * WEEKDAY_FACTOR[wd] * wxFactor * between(0.75, 1.25);
      if (day === overloadDay) total *= 1.9;
      const cats = splitCategories(total);
      const declared: { category: CategoryCode; kg: number }[] = [];
      for (const c of cats) {
        // ~30 % des viennoiseries / pâtisseries déclarées en pièces
        const inPieces = c.category !== "PAIN" && rand() < 0.3;
        const qty = inPieces ? Math.max(1, Math.round(c.kg / DEFAULT_PIECE_TO_KG[c.category])) : c.kg;
        const unit = inPieces ? "PIECES" : "KG";
        const estimatedKg = toKg(qty, unit, c.category);
        // Deux boulangeries vendent leurs viennoiseries et pâtisseries à prix réduit, les autres donnent
        const sells = SELLERS.includes(b.email) && c.category !== "PAIN" && c.category !== "AUTRE";
        const unitPriceCents = sells ? (unit === "PIECES" ? (c.category === "VIENNOISERIE" ? 50 : 120) : 400) : null;
        const totalPriceCents = unitPriceCents ? lineTotalCents(qty, unitPriceCents) : null;
        const decl = await prisma.pickupDeclaration.create({
          data: {
            bakeryId: b.id, date, category: c.category, estimatedQty: qty, unit, estimatedKg,
            mode: sells ? "VENTE" : "DON", unitPriceCents, totalPriceCents,
            createdById: b.userId, createdAt: declaredAt,
          },
        });
        pushAudit(declaredAt, b.userId, "DECLARATION", "PickupDeclaration", decl.id, { day, category: c.category, qty, unit, mode: sells ? "VENTE" : "DON", unitPriceCents });
        declared.push({ category: c.category, kg: estimatedKg });
      }
      stopsInput.push({ id: b.id, lat: b.lat, lng: b.lng, kg: r1(declared.reduce((s, x) => s + x.kg, 0)), cats: declared });
    }

    if (stopsInput.length === 0) continue;
    const plan = planRoutes(DEPOT, stopsInput, [{ id: collector.id, capacityKg: 80 }], { detour: 1.3 });
    const planned = plan.routes[0];
    const startedAt = parisInstant(day, "17:30");
    const route = await prisma.route.create({
      data: {
        date,
        collectorId: collector.id,
        status: isToday ? "PLANIFIEE" : "TERMINEE",
        estimatedKg: planned.loadKg,
        distanceKm: planned.km,
        startedAt: isToday ? null : startedAt,
        endedAt: isToday ? null : parisInstant(day, "19:20"),
      },
    });
    pushAudit(parisInstant(day, "17:05"), admin.id, "TOURNEE_GENEREE", "Route", route.id, { day, stops: planned.stopIds.length, km: planned.km, kg: planned.loadKg });

    for (const [order, bakeryId] of planned.stopIds.entries()) {
      const s = stopsInput.find((x) => x.id === bakeryId)!;
      const collectedAt = parisInstant(day, `${17 + Math.floor((35 + order * 20) / 60)}:${String((35 + order * 20) % 60).padStart(2, "0")}`);
      const missed = !isToday && rand() < 0.03;
      const stop = await prisma.pickupStop.create({
        data: {
          routeId: route.id,
          bakeryId,
          order: order + 1,
          estimatedKg: s.kg,
          status: isToday ? "A_FAIRE" : missed ? "ABSENT" : "COLLECTE",
          collectedAt: isToday ? null : collectedAt,
          temperatureC: isToday || missed ? null : r1(between(11, 19)),
          visualCheckOk: isToday || missed ? null : rand() > 0.03,
          notes: missed ? "Boutique fermée à notre passage" : null,
        },
      });
      if (isToday || missed) continue;
      const weights: Record<string, number> = {};
      for (const c of s.cats) {
        const actual = r1(Math.max(0.2, c.kg * between(0.85, 1.15)));
        const destinationId = pickDestination(c.category, destIds);
        await prisma.collection.create({ data: { stopId: stop.id, category: c.category, actualWeightKg: actual, destinationId } });
        weights[c.category] = actual;
      }
      pushAudit(collectedAt, collectorUser.id, "ENLEVEMENT", "PickupStop", stop.id, {
        day,
        bakeryId,
        weights,
        temperatureC: stop.temperatureC,
        visualCheckOk: stop.visualCheckOk,
      });
    }
  }

  // Signalements d'exemple
  const issueDay = addDays(today, -6);
  const issue = await prisma.issue.create({
    data: { bakeryId: bakeries[1].id, date: dayToDate(issueDay), type: "QUANTITE_ERRONEE", message: "J'ai déclaré 4 kg de pain au lieu de 14 kg, désolé !", status: "RESOLU" },
  });
  pushAudit(parisInstant(issueDay, "17:20"), bakeries[1].userId, "SIGNALEMENT", "Issue", issue.id, { type: issue.type });
  const issue2 = await prisma.issue.create({
    data: { bakeryId: bakeries[0].id, date: dayToDate(addDays(today, -2)), type: "COLLECTEUR_ABSENT", message: "Personne n'est passé avant 19h30.", status: "OUVERT" },
  });
  pushAudit(parisInstant(addDays(today, -2), "19:45"), bakeries[0].userId, "SIGNALEMENT", "Issue", issue2.id, { type: issue2.type });

  auditRows.sort((a, b) => (a.at as Date).getTime() - (b.at as Date).getTime());
  // Les hash ont été calculés dans l'ordre d'insertion ; on recalcule la chaîne dans l'ordre chronologique
  let prev = GENESIS_HASH;
  for (const r of auditRows) {
    const at = r.at as Date;
    r.prevHash = prev;
    r.hash = computeAuditHash(prev, { at: at.toISOString(), actorId: r.actorId ?? null, action: r.action, entity: r.entity, entityId: r.entityId, payload: r.payload });
    prev = r.hash;
  }
  await prisma.auditLog.createMany({ data: auditRows });

  const counts = {
    déclarations: await prisma.pickupDeclaration.count(),
    tournées: await prisma.route.count(),
    collectes: await prisma.collection.count(),
    audit: await prisma.auditLog.count(),
  };
  console.log("Seed terminé :", counts);
  console.log(`Mot de passe de tous les comptes de démo : ${DEMO_PASSWORD}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
