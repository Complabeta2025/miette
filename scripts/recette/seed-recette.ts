/**
 * Prépare les comptes et référentiels de recette en PRÉPRODUCTION :
 *   5 boulangeries RECETTE-01 à RECETTE-05, un collecteur RECETTE-CARGO (80 kg), une destination fictive.
 *
 * - Ajoute ou met à jour UNIQUEMENT des données « RECETTE-… » ; ne supprime rien, ne touche ni à votre administrateur
 *   ni aux autres données ; relançable sans doublons (comptes recherchés par e-mail, boutiques par nom).
 * - Les mots de passe de test sont générés à chaque exécution (renouvelés si le script est relancé) et affichés une seule
 *   fois : ils ne sont écrits nulle part dans le dépôt. Redirigez la sortie vers un fichier protégé (chmod 600).
 * - Les comptes de recette ont les CGU en cours déjà acceptées (le parcours d'acceptation est couvert par les tests
 *   automatiques) ; la prévision reste désactivée ; les adresses e-mail des boutiques sont vides (aucun envoi réel).
 *
 * Exécution : voir docs/RECETTE-PREPROD.md.
 */
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db";
import { LEGAL_VERSION } from "@/lib/legal";
import { ALL_CATEGORIES } from "./categories";
import { assertPreproduction, BAKERY_NAMES, COLLECTOR_NAME, DESTINATION_NAME, emailOf, newPassword } from "./common";

const SITES: Record<string, { lat: number; lng: number; address: string }> = {
  "RECETTE-01": { lat: 48.8589, lng: 2.3797, address: "1 rue de la Recette (fictive)" },
  "RECETTE-02": { lat: 48.8631, lng: 2.3753, address: "2 rue de la Recette (fictive)" },
  "RECETTE-03": { lat: 48.8667, lng: 2.3821, address: "3 rue de la Recette (fictive)" },
  "RECETTE-04": { lat: 48.8541, lng: 2.3739, address: "4 rue de la Recette (fictive)" },
  "RECETTE-05": { lat: 48.8601, lng: 2.3868, address: "5 rue de la Recette (fictive)" },
};

async function main() {
  await assertPreproduction();
  const accepted = { termsVersion: LEGAL_VERSION, termsAcceptedAt: new Date() };
  const creds: { rôle: string; compte: string; motDePasse: string }[] = [];
  const before = { users: await prisma.user.count(), bakeries: await prisma.bakery.count() };

  for (const name of BAKERY_NAMES) {
    const site = SITES[name];
    const existing = await prisma.bakery.findFirst({ where: { name } });
    const data = {
      name, address: site.address, postalCode: "75011", city: "Paris", lat: site.lat, lng: site.lng,
      contactName: `Contact ${name}`, phone: null, email: null, // pas d'e-mail : aucun rappel ni message réel
      pickupWindowStart: "17:30", pickupWindowEnd: "19:30", declarationCutoff: "17:00", closedDays: [] as number[],
      active: true, pendingApproval: false,
    };
    const bakery = existing ? await prisma.bakery.update({ where: { id: existing.id }, data }) : await prisma.bakery.create({ data });
    const password = newPassword();
    const email = emailOf(name);
    await prisma.user.upsert({
      where: { email },
      create: { email, name: `${name} (compte de test)`, role: "BAKERY", bakeryId: bakery.id, passwordHash: await bcrypt.hash(password, 12), active: true, ...accepted },
      update: { passwordHash: await bcrypt.hash(password, 12), active: true, bakeryId: bakery.id, ...accepted },
    });
    creds.push({ rôle: "Boulangerie", compte: email, motDePasse: password });
  }

  const cargoEmail = emailOf(COLLECTOR_NAME);
  const cargoPassword = newPassword();
  const cargoUser = await prisma.user.upsert({
    where: { email: cargoEmail },
    create: { email: cargoEmail, name: COLLECTOR_NAME, role: "COLLECTOR", passwordHash: await bcrypt.hash(cargoPassword, 12), active: true, ...accepted },
    update: { passwordHash: await bcrypt.hash(cargoPassword, 12), active: true, ...accepted },
  });
  await prisma.collector.upsert({
    where: { userId: cargoUser.id },
    create: { userId: cargoUser.id, transportMode: "VELO_CARGO", capacityKg: 80, active: true },
    update: { transportMode: "VELO_CARGO", capacityKg: 80, active: true },
  });
  creds.push({ rôle: "Collecteur (80 kg)", compte: cargoEmail, motDePasse: cargoPassword });

  const dest = await prisma.destination.findFirst({ where: { name: DESTINATION_NAME } });
  const destData = { name: DESTINATION_NAME, type: "ASSOCIATION" as const, address: "Adresse fictive de recette", acceptedCategories: ALL_CATEGORIES, contact: "contact fictif", active: true };
  if (dest) await prisma.destination.update({ where: { id: dest.id }, data: destData });
  else await prisma.destination.create({ data: destData });

  const after = { users: await prisma.user.count(), bakeries: await prisma.bakery.count() };
  console.log("Référentiels de recette prêts.");
  console.log(`Comptes : ${before.users} → ${after.users} · boutiques : ${before.bakeries} → ${after.bakeries} (aucune donnée existante modifiée ou supprimée).`);
  const otherCollectors = await prisma.collector.count({ where: { active: true, user: { email: { not: cargoEmail } } } });
  if (otherCollectors > 0) console.log(`ATTENTION : ${otherCollectors} autre(s) collecteur(s) actif(s) : les scénarios de tournée exigent que RECETTE-CARGO soit le seul collecteur actif.`);
  console.log("\nIdentifiants de test (affichés UNE SEULE FOIS, renouvelés à chaque exécution) :\n");
  console.log("| Rôle | Compte | Mot de passe |\n|---|---|---|");
  for (const c of creds) console.log(`| ${c.rôle} | ${c.compte} | ${c.motDePasse} |`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
