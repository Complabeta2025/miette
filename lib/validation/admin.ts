import { z } from "zod";
import { CATEGORIES } from "@/lib/domain/types";

const hm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Heure au format HH:MM");
const optText = z
  .string()
  .trim()
  .max(200)
  .transform((v) => (v === "" ? null : v))
  .nullable();
const num = (min: number, max: number) =>
  z.preprocess((v) => (typeof v === "string" ? Number(v.replace(",", ".")) : v), z.number().min(min).max(max));

export const bakerySchema = z.object({
  name: z.string().trim().min(2, "Nom requis").max(120),
  address: z.string().trim().min(3, "Adresse requise").max(200),
  postalCode: z.string().trim().regex(/^\d{5}$/, "Code postal à 5 chiffres"),
  city: z.string().trim().min(1).max(80),
  lat: num(41, 52),
  lng: num(-6, 10),
  contactName: optText,
  phone: optText,
  email: z.union([z.literal(""), z.string().trim().email("Email invalide")]).transform((v) => v || null),
  pickupWindowStart: hm,
  pickupWindowEnd: hm,
  declarationCutoff: hm,
  closedDays: z.array(z.coerce.number().int().min(0).max(6)).default([]),
  avgDailyProductionKg: z.preprocess((v) => (v === "" || v == null ? null : Number(String(v).replace(",", "."))), z.number().min(0).max(5000).nullable()),
});

export const destinationSchema = z.object({
  name: z.string().trim().min(2, "Nom requis").max(120),
  type: z.enum(["TRANSFORMATEUR", "ASSOCIATION", "METHANISATION"]),
  address: optText,
  contact: optText,
  acceptedCategories: z.array(z.enum(CATEGORIES)).default([]),
});

export const userSchema = z
  .object({
    name: z.string().trim().min(2, "Nom requis").max(120),
    email: z.string().trim().toLowerCase().email("Email invalide"),
    role: z.enum(["BAKERY", "COLLECTOR", "ADMIN", "PICKER"]),
    bakeryId: z.string().optional().transform((v) => v || null),
    password: z.string().min(8, "Mot de passe : 8 caractères minimum"),
    transportMode: z.enum(["VELO_CARGO", "UTILITAIRE_ELEC"]).default("VELO_CARGO"),
    capacityKg: num(1, 5000).optional(),
  })
  .refine((u) => u.role !== "BAKERY" || !!u.bakeryId, { message: "Choisissez la boulangerie", path: ["bakeryId"] });

export const collectorSchema = z.object({
  transportMode: z.enum(["VELO_CARGO", "UTILITAIRE_ELEC"]),
  capacityKg: num(1, 5000),
});

export const settingsSchema = z.object({
  co2PerKgFood: num(0, 20),
  co2PerKmVeloCargo: num(0, 5),
  co2PerKmUtilitaire: num(0, 5),
  detourVeloCargo: num(1, 3),
  detourUtilitaire: num(1, 3),
  reminderMinutesBefore: num(5, 240),
  depotName: z.string().trim().min(1).max(120),
  depotAddress: z.string().trim().max(200),
  depotLat: num(41, 52),
  depotLng: num(-6, 10),
  piece_PAIN: num(0.01, 5),
  piece_VIENNOISERIE: num(0.01, 5),
  piece_PATISSERIE: num(0.01, 5),
  piece_AUTRE: num(0.01, 5),
});

/** FormData → objet (les champs multiples deviennent des tableaux) */
export function formToObject(fd: FormData, multi: string[] = []): Record<string, unknown> {
  const o: Record<string, unknown> = {};
  for (const k of new Set(fd.keys())) {
    if (k.startsWith("$")) continue; // champs internes Next.js
    o[k] = multi.includes(k) ? fd.getAll(k).map(String) : String(fd.get(k) ?? "");
  }
  for (const k of multi) o[k] ??= [];
  return o;
}
