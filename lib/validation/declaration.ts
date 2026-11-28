import { z } from "zod";
import { CATEGORIES, UNITS } from "@/lib/domain/types";

export const declarationItemSchema = z
  .object({
    category: z.enum(CATEGORIES),
    qty: z.number().positive("La quantité doit être positive").max(500, "Quantité trop élevée"),
    unit: z.enum(UNITS),
    mode: z.enum(["DON", "VENTE"]).default("DON"),
    /** Prix unitaire en centimes (par kg ou par pièce), obligatoire en cas de vente */
    unitPriceCents: z.number().int().min(1).max(100_000).nullable().default(null),
  })
  .refine((i) => i.unit !== "PIECES" || Number.isInteger(i.qty), {
    message: "Les pièces se comptent en nombre entier.",
    path: ["qty"],
  })
  .refine((i) => i.mode === "DON" || i.unitPriceCents !== null, {
    message: "Indiquez un prix pour les invendus vendus.",
    path: ["unitPriceCents"],
  })
  .transform((i) => (i.mode === "DON" ? { ...i, unitPriceCents: null } : i));

export const declarationSchema = z.discriminatedUnion("nothing", [
  z.object({ nothing: z.literal(true) }),
  z.object({
    nothing: z.literal(false),
    items: z
      .array(declarationItemSchema)
      .min(1, "Choisissez au moins une catégorie")
      .max(CATEGORIES.length)
      .refine((items) => new Set(items.map((i) => i.category)).size === items.length, "Catégorie en double"),
  }),
]);
export type DeclarationInput = z.infer<typeof declarationSchema>;

export const issueSchema = z.object({
  type: z.enum(["COLLECTEUR_ABSENT", "QUANTITE_ERRONEE", "CORRECTION_DECLARATION", "AUTRE"]),
  message: z.string().trim().min(3, "Décrivez le problème en quelques mots").max(1000),
});

export const productionSchema = z.object({
  avgDailyProductionKg: z.number().min(0).max(2000).nullable(),
});

const password = z.string().min(8, "Le mot de passe doit contenir au moins 8 caractères.").max(200);

export const signupSchema = z.object({
  bakeryName: z.string().trim().min(2, "Indiquez le nom de la boulangerie.").max(120),
  address: z.string().trim().min(3, "Indiquez l'adresse.").max(200),
  postalCode: z.string().trim().regex(/^\d{5}$/, "Code postal à 5 chiffres."),
  city: z.string().trim().min(1, "Indiquez la ville.").max(80),
  contactName: z.string().trim().min(2, "Indiquez votre nom.").max(120),
  phone: z.string().trim().max(30).optional().transform((v) => v || null),
  email: z.string().trim().toLowerCase().email("Adresse e-mail invalide."),
  password,
  consent: z.literal("on", { message: "Merci d'accepter les conditions d'utilisation des données." }),
});

export const forgotSchema = z.object({ email: z.string().trim().toLowerCase().email("Adresse e-mail invalide.") });

export const resetSchema = z
  .object({ token: z.string().min(20).max(200), password, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { message: "Les deux mots de passe ne correspondent pas.", path: ["confirm"] });
