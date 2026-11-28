/**
 * Joue les scénarios de recette JDD-01 à JDD-09 en PRÉPRODUCTION et imprime, pour chacun, les étapes, le résultat
 * attendu et le résultat réellement observé.
 *
 * Les actions passent par la couche de services de l'application, celle qu'appellent les écrans : mêmes validations,
 * mêmes verrous (17 h Paris, capacité, espèces, doublons), même journal d'audit. Les heures sont des instants
 * simulés (« 16:30 », « 17:30 » à Paris) transmis aux services : l'horloge du VPS n'est jamais modifiée.
 * JDD-09 passe en plus par le vrai serveur HTTP (connexion réelle, lecture de la photo).
 * JDD-08 (mode avion) exige un vrai téléphone : il est listé comme manuel.
 *
 * Chaque scénario a son propre jour (RECETTE_FIRST_DAY + n) et repart de zéro sur ce jour : relançable sans doublons.
 * N'efface que les tournées du collecteur RECETTE-CARGO et les déclarations/fermetures/signalements des boutiques RECETTE-…
 * (le journal d'audit, inaltérable, conserve l'historique de toutes les exécutions).
 */
import bcrypt from "bcryptjs";
import sharp from "sharp";
import { prisma } from "@/lib/db";
import { appendAudit, verifyAuditLog } from "@/lib/audit";
import { declarationSchema } from "@/lib/validation/declaration";
import { stopUpdateSchema } from "@/lib/validation/stop";
import { applyCorrection, DeclarationError, saveDeclaration } from "@/lib/services/declarations";
import { recordStop, StopError } from "@/lib/services/collector";
import { cancelStop, generateRoutes, PlanError, validateRoute } from "@/lib/services/routes";
import { addClosure } from "@/lib/services/closures";
import { declarationStatus } from "@/lib/services/admin-stats";
import { bakeryHistory } from "@/lib/services/bakery-stats";
import { getSettings } from "@/lib/services/settings";
import { savePhoto } from "@/lib/storage";
import { needsReminder } from "@/lib/domain/reminders";
import { dayToDate, parisWeekday } from "@/lib/domain/time";
import { formatEuros } from "@/lib/domain/pricing";
import { assertPreproduction, atParis, BAKERY_NAMES, COLLECTOR_NAME, dayN, emailOf, newPassword } from "./common";

interface Check { label: string; expected: string; observed: string; ok: boolean }
interface Result { id: string; title: string; day?: string; steps: string[]; checks: Check[]; manual?: string }

const results: Result[] = [];
const eq = (label: string, expected: string, observed: string): Check => ({ label, expected, observed, ok: expected === observed });
const yes = (label: string, expected: string, ok: boolean, observed: string): Check => ({ label, expected, observed, ok });
const kg = (n: number) => `${n.toLocaleString("fr-FR", { maximumFractionDigits: 2 })} kg`;

async function main() {
  await assertPreproduction();

  const bakeries = await prisma.bakery.findMany({ where: { name: { in: BAKERY_NAMES } }, include: { users: true } });
  const cargoUser = await prisma.user.findUnique({ where: { email: emailOf(COLLECTOR_NAME) }, include: { collector: true } });
  if (bakeries.length !== 5 || !cargoUser?.collector) {
    console.error("Référentiels de recette absents : lancez d'abord seed-recette.ts.");
    process.exit(2);
  }
  const others = await prisma.collector.count({ where: { active: true, id: { not: cargoUser.collector.id } } });
  if (others > 0) {
    console.error(`REFUS : ${others} autre(s) collecteur(s) actif(s). Les tournées répartiraient la charge entre véhicules et fausseraient la recette : RECETTE-CARGO doit être le seul collecteur actif pendant la recette.`);
    process.exit(2);
  }
  const admin = await prisma.user.findFirst({ where: { role: "ADMIN", active: true }, orderBy: { createdAt: "asc" } });
  if (!admin) {
    console.error("Aucun administrateur actif : le journal d'audit a besoin d'un acteur administrateur.");
    process.exit(2);
  }
  const B = (n: number) => bakeries.find((b) => b.name === `RECETTE-0${n}`)!;
  const userOf = (n: number) => B(n).users.find((u) => u.email === emailOf(B(n).name))!;
  const collectorId = cargoUser.collector.id;
  const bakeryIds = bakeries.map((b) => b.id);
  const settings = await getSettings();

  const resetDay = async (day: string) => {
    const date = dayToDate(day);
    await prisma.route.deleteMany({ where: { date, collectorId } });
    await prisma.pickupDeclaration.deleteMany({ where: { date, bakeryId: { in: bakeryIds } } });
    await prisma.bakeryClosure.deleteMany({ where: { date, bakeryId: { in: bakeryIds } } });
    await prisma.issue.deleteMany({ where: { date, bakeryId: { in: bakeryIds } } });
  };
  type Item = { category: "PAIN" | "VIENNOISERIE" | "PATISSERIE" | "AUTRE"; qty: number; unit: "KG" | "PIECES"; mode?: "DON" | "VENTE"; unitPriceCents?: number };
  const declare = (n: number, day: string, hm: string, items: Item[] | "nothing", photoUrl: string | null = null) =>
    saveDeclaration({
      bakeryId: B(n).id,
      userId: userOf(n).id,
      input: declarationSchema.parse(items === "nothing" ? { nothing: true } : { nothing: false, items: items.map((i) => ({ mode: "DON", unitPriceCents: null, ...i })) }),
      photoUrl,
      now: atParis(day, hm),
    });
  const stopOf = async (day: string, n: number) =>
    prisma.pickupStop.findFirstOrThrow({ where: { route: { date: dayToDate(day), collectorId }, bakeryId: B(n).id }, include: { collections: true } });
  const collect = async (stopId: string, day: string, clientId: string, payload: Record<string, unknown>) => {
    const parsed = stopUpdateSchema.safeParse({ clientId, visualCheckOk: true, notes: null, reason: null, cashReceivedCents: null, collectedAt: atParis(day, "18:10").toISOString(), ...payload });
    if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "invalide", duplicate: false };
    try {
      const r = await recordStop({ stopId, collectorId, actorId: cargoUser.id, input: parsed.data, photoUrl: null });
      return { error: null as string | null, duplicate: r.duplicate };
    } catch (e) {
      if (e instanceof StopError) return { error: `${e.status} ${e.message}`, duplicate: false };
      throw e;
    }
  };
  const photo = async () => {
    const buf = await sharp({ create: { width: 64, height: 48, channels: 3, background: "#c8883a" } }).jpeg().toBuffer();
    return savePhoto(new File([new Uint8Array(buf)], "recette.jpg", { type: "image/jpeg" }));
  };

  // ───────────────────────── JDD-01 · Don ─────────────────────────
  {
    const day = dayN(1);
    await resetDay(day);
    const photoUrl = await photo();
    await declare(1, day, "16:30", [{ category: "PAIN", qty: 12, unit: "KG" }], photoUrl);
    await generateRoutes(day, admin.id);
    const stop = await stopOf(day, 1);
    const r = await collect(stop.id, day, "recette-jdd01-a", { status: "COLLECTE", weights: [{ category: "PAIN", kg: 12, pieces: null }] });
    const after = await stopOf(day, 1);
    const hist = await bakeryHistory(B(1).id, 8, dayN(7));
    const row = hist.recent.find((x) => x.day === day);
    results.push({
      id: "JDD-01", title: "Don", day,
      steps: ["RECETTE-01 déclare 12 kg de pain en don (avant 17 h Paris, avec photo).", "L'administration génère la tournée.", "Le collecteur enregistre « Collecté », 12 kg de pain."],
      checks: [
        yes("Enregistrement accepté", "aucune erreur", r.error === null, r.error ?? "aucune erreur"),
        eq("Statut de l'arrêt", "COLLECTE", after.status),
        eq("Poids dans l'historique de la boutique", kg(12), kg(row?.collected ?? 0)),
        eq("Montant dû en espèces", formatEuros(0), formatEuros(after.cashDueCents ?? 0)),
      ],
    });
  }

  // ───────────────────────── JDD-02 · Vente partielle ─────────────────────────
  {
    const day = dayN(2);
    await resetDay(day);
    await declare(2, day, "16:30", [{ category: "VIENNOISERIE", qty: 20, unit: "PIECES", mode: "VENTE", unitPriceCents: 90 }]);
    await generateRoutes(day, admin.id);
    const decl = await prisma.pickupDeclaration.findFirstOrThrow({ where: { bakeryId: B(2).id, date: dayToDate(day) } });
    const stop = await stopOf(day, 2);
    const w = [{ category: "VIENNOISERIE", kg: 1.5, pieces: 12 }];
    const noReason = await collect(stop.id, day, "recette-jdd02-a", { status: "PARTIEL", weights: w, cashReceivedCents: 1000 });
    const noNote = await collect(stop.id, day, "recette-jdd02-b", { status: "PARTIEL", weights: w, cashReceivedCents: 1000, reason: "QUANTITE_DIFFERENTE" });
    const ok = await collect(stop.id, day, "recette-jdd02-c", { status: "PARTIEL", weights: w, cashReceivedCents: 1000, reason: "QUANTITE_DIFFERENTE", notes: "Monnaie manquante : 0,80 € à régler au prochain passage" });
    const saved = await stopOf(day, 2);
    const auditBefore = await prisma.auditLog.count();
    const replay = await collect(stop.id, day, "recette-jdd02-c", { status: "PARTIEL", weights: w, cashReceivedCents: 1000, reason: "QUANTITE_DIFFERENTE", notes: "Monnaie manquante : 0,80 € à régler au prochain passage" });
    const after = await stopOf(day, 2);
    results.push({
      id: "JDD-02", title: "Vente partielle", day,
      steps: ["RECETTE-02 déclare 20 viennoiseries à 0,90 € (vente).", "Le collecteur tente d'enregistrer une collecte partielle (12 pièces, 1,5 kg, 10 € remis) sans motif, puis avec motif mais sans expliquer l'écart d'espèces, puis complète.", "Le même envoi est rejoué (même identifiant, comme après une coupure réseau)."],
      checks: [
        eq("Montant déclaré", formatEuros(1800), formatEuros(decl.totalPriceCents ?? 0)),
        yes("Sans motif : refusé", "refus « Indiquez le motif »", (noReason.error ?? "").includes("motif"), noReason.error ?? "accepté à tort"),
        yes("Écart d'espèces sans explication : refusé", "refus « expliquez l'écart »", (noNote.error ?? "").includes("écart"), noNote.error ?? "accepté à tort"),
        yes("Saisie complète acceptée", "aucune erreur", ok.error === null, ok.error ?? "aucune erreur"),
        eq("Statut", "PARTIEL", saved.status),
        eq("Montant dû sur les 12 pièces prises", formatEuros(1080), formatEuros(saved.cashDueCents ?? 0)),
        eq("Espèces remises", formatEuros(1000), formatEuros(saved.cashReceivedCents ?? 0)),
        eq("Écart d'espèces", formatEuros(80), formatEuros((saved.cashDueCents ?? 0) - (saved.cashReceivedCents ?? 0))),
        eq("Motif enregistré", "QUANTITE_DIFFERENTE", saved.reason ?? "(aucun)"),
        yes("Rejeu reconnu comme doublon", "duplicate = true", replay.duplicate === true && replay.error === null, replay.duplicate ? "duplicate = true" : "non reconnu"),
        eq("Lignes de collecte après rejeu", "1", String(after.collections.length)),
        eq("Entrées d'audit ajoutées par le rejeu", "0", String((await prisma.auditLog.count()) - auditBefore)),
      ],
    });
  }

  // ───────────────────────── JDD-03 · Deux rotations ─────────────────────────
  {
    const day = dayN(3);
    await resetDay(day);
    for (const [n, q] of [[1, 30], [2, 25], [3, 25], [4, 20]] as const) await declare(n, day, "16:30", [{ category: "PAIN", qty: q, unit: "KG" }]);
    await generateRoutes(day, admin.id);
    const route = await prisma.route.findFirstOrThrow({ where: { date: dayToDate(day), collectorId }, include: { stops: true } });
    const byTrip = new Map<number, number>();
    for (const s of route.stops) byTrip.set(s.trip, (byTrip.get(s.trip) ?? 0) + s.estimatedKg);
    const loads = [...byTrip.entries()].sort((a, b) => a[0] - b[0]).map(([, v]) => Math.round(v * 10) / 10);
    let validated = "validé";
    try { await validateRoute(route.id, admin.id); } catch (e) { validated = e instanceof PlanError ? e.message : String(e); }
    results.push({
      id: "JDD-03", title: "Deux rotations", day,
      steps: ["Quatre boutiques déclarent 30 + 25 + 25 + 20 kg de pain.", "L'administration génère la tournée puis valide le plan."],
      checks: [
        eq("Charge totale", kg(100), kg(loads.reduce((a, b) => a + b, 0))),
        eq("Nombre de rotations", "2", String(byTrip.size)),
        yes("Chaque rotation ≤ 80 kg", "toutes ≤ 80 kg", loads.every((l) => l <= 80), loads.map(kg).join(" + ")),
        eq("Validation du plan", "validé", validated),
      ],
    });
  }

  // ───────────────────────── JDD-04 · Arrêt trop lourd ─────────────────────────
  {
    const day = dayN(4);
    await resetDay(day);
    await declare(5, day, "16:30", [{ category: "PAIN", qty: 100, unit: "KG" }]);
    await declare(1, day, "16:30", [{ category: "PAIN", qty: 10, unit: "KG" }]);
    await generateRoutes(day, admin.id);
    const heavy = await stopOf(day, 5);
    const route = await prisma.route.findFirstOrThrow({ where: { date: dayToDate(day), collectorId } });
    let blocked = "validation acceptée à tort";
    try { await validateRoute(route.id, admin.id); } catch (e) { blocked = e instanceof PlanError ? e.message : String(e); }
    await cancelStop(heavy.id, admin.id);
    let after = "validé";
    try { await validateRoute(route.id, admin.id); } catch (e) { after = e instanceof PlanError ? e.message : String(e); }
    const audit = await prisma.auditLog.count({ where: { action: "ARRET_ANNULE", entityId: heavy.id } });
    results.push({
      id: "JDD-04", title: "Arrêt trop lourd", day,
      steps: ["RECETTE-05 déclare 100 kg sur un seul arrêt (RECETTE-01 : 10 kg).", "L'administration génère la tournée et tente de valider le plan.", "Elle annule l'arrêt reporté, puis valide à nouveau."],
      checks: [
        eq("Statut de l'arrêt de 100 kg", "REPORTE", heavy.status),
        yes("Validation bloquée tant que l'arrêt n'est pas traité", "refus mentionnant le report", blocked.includes("reporté"), blocked),
        eq("Validation après annulation de l'arrêt", "validé", after),
        eq("Annulation tracée dans l'audit", "1", String(audit)),
      ],
    });
  }

  // ───────────────────────── JDD-05 · Pesée excessive ─────────────────────────
  {
    const day = dayN(5);
    await resetDay(day);
    await declare(1, day, "16:30", [{ category: "PAIN", qty: 70, unit: "KG" }]);
    await generateRoutes(day, admin.id);
    const stop = await stopOf(day, 1);
    const r = await collect(stop.id, day, "recette-jdd05-a", { status: "COLLECTE", weights: [{ category: "PAIN", kg: 95, pieces: null }] });
    const after = await stopOf(day, 1);
    results.push({
      id: "JDD-05", title: "Pesée excessive", day,
      steps: ["RECETTE-01 déclare 70 kg ; la rotation dispose de 80 kg libres.", "Le collecteur tente d'enregistrer 95 kg."],
      checks: [
        yes("Pesée refusée par le serveur", "refus 409 « Place insuffisante »", (r.error ?? "").startsWith("409") && (r.error ?? "").includes("Place insuffisante"), r.error ?? "acceptée à tort"),
        eq("Lignes de collecte enregistrées", "0", String(after.collections.length)),
        eq("Statut de l'arrêt", "A_FAIRE", after.status),
      ],
    });
  }

  // ───────────────────────── JDD-06 · Zéro, oubli, fermeture ─────────────────────────
  {
    const day = dayN(6);
    await resetDay(day);
    await declare(2, day, "16:30", "nothing");
    await addClosure({ bakeryId: B(4).id, day, reason: "Recette : fermeture exceptionnelle", userId: userOf(4).id, now: atParis(day, "10:00") });
    const status = await declarationStatus(day);
    const st = (n: number) => status.find((s) => s.id === B(n).id)!;
    const reminder = async (n: number) => {
      const declared = (await prisma.pickupDeclaration.count({ where: { bakeryId: B(n).id, date: dayToDate(day) } })) > 0;
      const closed = (await prisma.bakeryClosure.count({ where: { bakeryId: B(n).id, date: dayToDate(day) } })) > 0 || B(n).closedDays.includes(parisWeekday(atParis(day, "16:40")));
      return needsReminder({ cutoff: B(n).declarationCutoff, reminderMinutes: settings.reminderMinutesBefore, now: atParis(day, "16:40"), declared, closedToday: closed, alreadySent: false });
    };
    results.push({
      id: "JDD-06", title: "Zéro, oubli, fermeture", day,
      steps: ["RECETTE-02 indique « Rien à remettre aujourd'hui ».", "RECETTE-03 ne déclare rien (oubli).", "RECETTE-04 indique une fermeture exceptionnelle.", "On évalue l'état du jour (administration) et la règle de rappel de 16 h 40."],
      checks: [
        eq("RECETTE-02 : état du jour", "RIEN", st(2).status),
        eq("RECETTE-03 : état du jour", "MANQUANTE", st(3).status),
        yes("RECETTE-04 : fermeture exceptionnelle", "fermée", st(4).closed === true, st(4).closed ? "fermée" : "non fermée"),
        eq("Rappel pour RECETTE-02 (a déclaré « rien »)", "non", (await reminder(2)) ? "oui" : "non"),
        eq("Rappel pour RECETTE-03 (oubli)", "oui", (await reminder(3)) ? "oui" : "non"),
        eq("Rappel pour RECETTE-04 (fermeture exceptionnelle)", "non", (await reminder(4)) ? "oui" : "non"),
      ],
    });
  }

  // ───────────────────────── JDD-07 · Correction après 17 h ─────────────────────────
  {
    const day = dayN(7);
    await resetDay(day);
    await declare(1, day, "16:30", [{ category: "PAIN", qty: 8, unit: "KG" }]);
    await generateRoutes(day, admin.id);
    let late = "accepté à tort";
    try { await declare(1, day, "17:30", [{ category: "PAIN", qty: 10, unit: "KG" }]); } catch (e) { late = e instanceof DeclarationError ? e.message : String(e); }
    const issue = await prisma.$transaction(async (tx) => {
      const i = await tx.issue.create({ data: { bakeryId: B(1).id, date: dayToDate(day), type: "CORRECTION_DECLARATION", message: "Recette : 2 kg de pain en plus à ajouter après 17 h." } });
      await appendAudit(tx, { actorId: userOf(1).id, action: "SIGNALEMENT", entity: "Issue", entityId: i.id, payload: { type: i.type } });
      return i;
    });
    await applyCorrection({ issueId: issue.id, adminId: admin.id, quantities: { PAIN: 10 } });
    const stop = await stopOf(day, 1);
    const decl = await prisma.pickupDeclaration.findFirstOrThrow({ where: { bakeryId: B(1).id, date: dayToDate(day) } });
    const audit = await prisma.auditLog.count({ where: { action: "DECLARATION_CORRIGEE_ADMIN", entityId: issue.id } });
    const resolved = (await prisma.issue.findUniqueOrThrow({ where: { id: issue.id } })).status;
    results.push({
      id: "JDD-07", title: "Correction après 17 h", day,
      steps: ["RECETTE-01 déclare 8 kg à 16 h 30 ; la tournée est générée.", "À 17 h 30 (Paris), la boutique tente de modifier sa déclaration : verrouillé.", "Elle demande une correction (+2 kg) ; l'administration l'applique."],
      checks: [
        yes("Modification directe après la limite refusée", "refus « heure limite »", late.includes("heure limite"), late),
        eq("Charge de l'arrêt après validation", kg(10), kg(stop.estimatedKg)),
        eq("Quantité déclarée corrigée", kg(10), kg(decl.estimatedQty)),
        eq("Correction dans l'audit", "1", String(audit)),
        eq("Demande de correction", "RESOLU", resolved),
      ],
    });
  }

  // ───────────────────────── JDD-08 · Hors ligne (manuel) ─────────────────────────
  results.push({
    id: "JDD-08", title: "Hors ligne", steps: [
      "Sur un téléphone connecté en tant que RECETTE-CARGO, ouvrir la tournée du jour, puis activer le mode avion.",
      "Ouvrir un arrêt, saisir « Collecté », un poids, « Conforme », valider : « Pas de réseau… gardé sur le téléphone ».",
      "Sur la liste, le bandeau indique « N enregistrement(s) sur cet appareil, en attente d'envoi ».",
      "Désactiver le mode avion : le bandeau passe à « synchronisé ✓ » et l'arrêt apparaît « Collecté » une seule fois.",
    ], checks: [], manual: "À JOUER SUR UN VRAI TÉLÉPHONE (impossible depuis le serveur). Couvert en automatique par e2e/hors-ligne.spec.ts (simulation de coupure réseau et de session expirée).",
  });

  // ───────────────────────── JDD-09 · Confidentialité (HTTP réel) ─────────────────────────
  {
    const day = dayN(1);
    const decl = await prisma.pickupDeclaration.findFirst({ where: { bakeryId: B(1).id, date: dayToDate(day), photoUrl: { not: null } } });
    const checks: Check[] = [];
    if (!decl?.photoUrl) {
      checks.push(yes("Photo de RECETTE-01 (JDD-01)", "présente", false, "absente : rejouez JDD-01"));
    } else {
      const base = process.env.RECETTE_BASE_URL ?? "http://127.0.0.1:3000";
      const emails = [emailOf(B(1).name), emailOf(B(3).name), emailOf(COLLECTOR_NAME)];
      const saved = await prisma.user.findMany({ where: { email: { in: emails } }, select: { email: true, passwordHash: true } });
      const temp = Object.fromEntries(emails.map((e) => [e, newPassword()]));
      try {
        // Mots de passe temporaires, restaurés ensuite : les identifiants distribués restent valables
        for (const e of emails) await prisma.user.update({ where: { email: e }, data: { passwordHash: await bcrypt.hash(temp[e], 10) } });
        const get = async (email: string) => {
          const jar = await httpLogin(base, email, temp[email]);
          if (!jar) return "connexion impossible";
          const res = await fetch(`${base}${decl.photoUrl}`, { headers: { cookie: jar }, redirect: "manual" });
          return `${res.status}${res.ok ? ` (${res.headers.get("content-type")})` : ""}`;
        };
        const anon = await fetch(`${base}${decl.photoUrl}`, { redirect: "manual" });
        const [own, other, cargo] = [await get(emails[0]), await get(emails[1]), await get(emails[2])];
        checks.push(
          eq("Sans connexion", "401", String(anon.status)),
          eq("RECETTE-01 (propriétaire) lit sa photo", "200 (image/jpeg)", own),
          eq("RECETTE-03 (autre boulangerie) lit la photo de RECETTE-01", "404", other),
          eq("RECETTE-CARGO (collecteur de la tournée) lit la photo", "200 (image/jpeg)", cargo),
        );
      } finally {
        for (const s of saved) await prisma.user.update({ where: { email: s.email }, data: { passwordHash: s.passwordHash } });
      }
    }
    results.push({
      id: "JDD-09", title: "Confidentialité", day,
      steps: ["Connexion réelle (HTTP) en tant que RECETTE-03, RECETTE-01 puis RECETTE-CARGO.", "Chacun tente d'ouvrir la photo jointe à la déclaration de RECETTE-01 (JDD-01).", "Un refus renvoie 404 : le serveur ne confirme même pas l'existence du fichier."],
      checks,
    });
  }

  const chain = await verifyAuditLog();
  results.push({
    id: "AUDIT", title: "Journal d'audit après la recette", steps: ["Vérification de la chaîne de hachage de tout le journal."],
    checks: [yes("Chaîne intacte", "intacte", chain.ok, chain.ok ? `intacte (${chain.count} entrées)` : `rompue à l'entrée ${chain.brokenAtId}`)],
  });

  report();
}

/** Connexion réelle à Auth.js (jeton CSRF puis identifiants) ; renvoie les cookies de session, ou null */
async function httpLogin(base: string, email: string, password: string): Promise<string | null> {
  const csrfRes = await fetch(`${base}/api/auth/csrf`);
  const { csrfToken } = (await csrfRes.json()) as { csrfToken: string };
  const jar = new Map<string, string>();
  const keep = (res: Response) => {
    for (const c of res.headers.getSetCookie()) {
      const [pair] = c.split(";");
      const i = pair.indexOf("=");
      jar.set(pair.slice(0, i), pair.slice(i + 1));
    }
  };
  keep(csrfRes);
  const cookie = () => [...jar].map(([k, v]) => `${k}=${v}`).join("; ");
  const res = await fetch(`${base}/api/auth/callback/credentials`, {
    method: "POST",
    redirect: "manual",
    headers: { "content-type": "application/x-www-form-urlencoded", cookie: cookie() },
    body: new URLSearchParams({ csrfToken, email, password, callbackUrl: `${base}/`, json: "true" }),
  });
  keep(res);
  return [...jar.keys()].some((k) => k.includes("session-token")) ? cookie() : null;
}

function report() {
  const failed = results.flatMap((r) => r.checks).filter((c) => !c.ok).length;
  const total = results.flatMap((r) => r.checks).length;
  console.log(`# Résultats de la recette — ${new Date().toISOString()}\n`);
  console.log(`Contrôles automatiques : **${total - failed}/${total} conformes**${failed ? ` — **${failed} écart(s)**` : ""}.\n`);
  for (const r of results) {
    console.log(`## ${r.id} · ${r.title}${r.day ? ` (journée de recette ${r.day})` : ""}\n`);
    console.log(r.steps.map((s, i) => `${i + 1}. ${s}`).join("\n") + "\n");
    if (r.manual) console.log(`> ${r.manual}\n`);
    if (r.checks.length) {
      console.log("| Contrôle | Résultat attendu | Résultat observé | |\n|---|---|---|---|");
      for (const c of r.checks) console.log(`| ${c.label} | ${c.expected} | ${c.observed.replace(/\|/g, "/")} | ${c.ok ? "✅" : "❌"} |`);
      console.log("");
    }
  }
  process.exitCode = failed ? 1 : 0;
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
