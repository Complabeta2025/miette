import { z } from "zod";
import { CATEGORIES } from "@/lib/domain/types";

/** Validation d'un enlèvement saisi par le collecteur (éventuellement hors ligne) */
export const stopUpdateSchema = z
  .object({
    clientId: z.string().min(8).max(64),
    status: z.enum(["COLLECTE", "ABSENT"]),
    weights: z
      .array(z.object({ category: z.enum(CATEGORIES), kg: z.number().min(0).max(500) }))
      .max(CATEGORIES.length)
      .default([]),
    temperatureC: z.number().min(-30).max(60).nullable().default(null),
    visualCheckOk: z.boolean().nullable().default(null),
    notes: z.string().trim().max(1000).nullable().default(null),
    /** Heure réelle de l'enlèvement côté appareil (utile hors ligne) */
    collectedAt: z.string().datetime(),
  })
  .superRefine((v, ctx) => {
    if (v.status === "COLLECTE") {
      if (!v.weights.some((w) => w.kg > 0)) ctx.addIssue({ code: "custom", message: "Indiquez au moins un poids." });
      if (v.visualCheckOk === null) ctx.addIssue({ code: "custom", message: "Le contrôle visuel est obligatoire." });
    }
    if (new Set(v.weights.map((w) => w.category)).size !== v.weights.length) {
      ctx.addIssue({ code: "custom", message: "Catégorie en double." });
    }
  });
export type StopUpdateInput = z.infer<typeof stopUpdateSchema>;
