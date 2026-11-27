import { z } from "zod";
import { CATEGORIES, UNITS } from "@/lib/domain/types";

export const declarationItemSchema = z.object({
  category: z.enum(CATEGORIES),
  qty: z.number().positive("La quantité doit être positive").max(500, "Quantité trop élevée"),
  unit: z.enum(UNITS),
});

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
  type: z.enum(["COLLECTEUR_ABSENT", "QUANTITE_ERRONEE", "AUTRE"]),
  message: z.string().trim().min(3, "Décrivez le problème en quelques mots").max(1000),
});

export const productionSchema = z.object({
  avgDailyProductionKg: z.number().min(0).max(2000).nullable(),
});
