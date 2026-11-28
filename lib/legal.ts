/**
 * Informations légales et version des CGU.
 *
 * Les mentions sont lues dans l'environnement : rien n'est inventé dans le code. Tant qu'une
 * information obligatoire manque, les pages légales ne sont PAS publiées en production
 * (APP_ENV=production) ; en préproduction elles s'affichent en brouillon, champs manquants surlignés
 * « À valider ». La liste complète à faire valider est dans docs/LEGAL-A-VALIDER.md.
 */

/** À incrémenter à chaque modification substantielle des CGU : chaque compte doit alors accepter à nouveau */
export const LEGAL_VERSION = "2026-11-28-brouillon-1";

export type AppEnv = "production" | "preproduction" | "dev";
export function appEnv(): AppEnv {
  const v = process.env.APP_ENV;
  return v === "production" || v === "preproduction" ? v : "dev";
}

const FIELDS = {
  publisherName: { env: "LEGAL_PUBLISHER_NAME", label: "dénomination de l’éditeur" },
  publisherForm: { env: "LEGAL_PUBLISHER_FORM", label: "forme juridique et capital" },
  publisherAddress: { env: "LEGAL_PUBLISHER_ADDRESS", label: "adresse du siège" },
  registration: { env: "LEGAL_REGISTRATION", label: "SIREN/SIRET et RCS" },
  vat: { env: "LEGAL_VAT", label: "numéro de TVA (si applicable)", optional: true },
  director: { env: "LEGAL_DIRECTOR", label: "directeur de la publication" },
  contactEmail: { env: "LEGAL_CONTACT_EMAIL", label: "adresse e-mail de contact" },
  contactPhone: { env: "LEGAL_CONTACT_PHONE", label: "téléphone de contact", optional: true },
  hostName: { env: "LEGAL_HOST_NAME", label: "hébergeur (nom)" },
  hostAddress: { env: "LEGAL_HOST_ADDRESS", label: "hébergeur (adresse)" },
  controller: { env: "LEGAL_DATA_CONTROLLER", label: "responsable de traitement" },
  retentionAccount: { env: "LEGAL_RETENTION_ACCOUNT", label: "durée de conservation des comptes" },
  retentionPhotos: { env: "LEGAL_RETENTION_PHOTOS", label: "durée de conservation des photos" },
  retentionAudit: { env: "LEGAL_RETENTION_AUDIT", label: "durée de conservation du journal d’audit" },
  transfers: { env: "LEGAL_TRANSFERS", label: "transferts hors UE (fournisseur d’e-mail) et garanties" },
  jurisdiction: { env: "LEGAL_JURISDICTION", label: "juridiction compétente" },
  salesRoles: { env: "LEGAL_SALES_ROLES", label: "rôles dans la vente (qui vend, qui achète, qui encaisse, propriété du lot)" },
  foodProtocol: { env: "LEGAL_FOOD_PROTOCOL", label: "protocole hygiène et transport validé" },
} as const;

export type LegalKey = keyof typeof FIELDS;

export function legalValue(key: LegalKey): string | null {
  const v = process.env[FIELDS[key].env]?.trim();
  return v ? v : null;
}

/** Champs obligatoires encore manquants (libellés) */
export function legalMissing(): string[] {
  return (Object.keys(FIELDS) as LegalKey[])
    .filter((k) => !("optional" in FIELDS[k]) && !legalValue(k))
    .map((k) => FIELDS[k].label);
}

export const legalComplete = () => legalMissing().length === 0;

/** Les pages légales sont-elles visibles ? Jamais en brouillon sur le domaine de production. */
export function legalPagesVisible(): boolean {
  return appEnv() !== "production" || legalComplete();
}

export const legalIsDraft = () => !legalComplete();

export function legalLabel(key: LegalKey): string {
  return FIELDS[key].label;
}
