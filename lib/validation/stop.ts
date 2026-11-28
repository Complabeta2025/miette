import { z } from "zod";
import { CATEGORIES, REASON_REQUIRED, STOP_REASONS } from "@/lib/domain/types";

const COLLECTOR_STATUSES = ["COLLECTE", "PARTIEL", "REFUSE", "ABSENT"] as const;

/** Validation d'un enlèvement saisi par le collecteur (éventuellement hors ligne) */
export const stopUpdateSchema = z
  .object({
    clientId: z.string().min(8).max(64),
    status: z.enum(COLLECTOR_STATUSES),
    weights: z
      .array(
        z.object({
          category: z.enum(CATEGORIES),
          kg: z.number().min(0).max(500),
          /** Pièces entières effectivement prises (lignes vendues à la pièce) */
          pieces: z.number().int().min(0).max(5000).nullable().default(null),
        }),
      )
      .max(CATEGORIES.length)
      .default([]),
    temperatureC: z.number().min(-30).max(60).nullable().default(null),
    visualCheckOk: z.boolean().nullable().default(null),
    reason: z.string().refine((r) => r in STOP_REASONS, "Motif inconnu.").nullable().default(null),
    notes: z.string().trim().max(1000).nullable().default(null),
    /** Espèces effectivement remises à la boulangerie (centimes) */
    cashReceivedCents: z.number().int().min(0).max(1_000_000).nullable().default(null),
    /** Heure réelle de l'enlèvement côté appareil (utile hors ligne) */
    collectedAt: z.string().datetime(),
  })
  .superRefine((v, ctx) => {
    const takes = v.status === "COLLECTE" || v.status === "PARTIEL";
    if (takes) {
      if (!v.weights.some((w) => w.kg > 0)) ctx.addIssue({ code: "custom", message: "Indiquez au moins un poids." });
      if (v.visualCheckOk === null) ctx.addIssue({ code: "custom", message: "Le contrôle visuel est obligatoire." });
    } else if (v.weights.some((w) => w.kg > 0)) {
      ctx.addIssue({ code: "custom", message: "Aucun poids ne peut être enregistré pour ce statut." });
    }
    if ((REASON_REQUIRED as readonly string[]).includes(v.status) && !v.reason) {
      ctx.addIssue({ code: "custom", message: "Indiquez le motif." });
    }
    if (v.reason === "AUTRE" && !v.notes) {
      ctx.addIssue({ code: "custom", message: "Précisez le motif dans la note." });
    }
    if (new Set(v.weights.map((w) => w.category)).size !== v.weights.length) {
      ctx.addIssue({ code: "custom", message: "Catégorie en double." });
    }
  });
export type StopUpdateInput = z.infer<typeof stopUpdateSchema>;
