export const CATEGORIES = ["PAIN", "VIENNOISERIE", "PATISSERIE", "AUTRE"] as const;
export type CategoryCode = (typeof CATEGORIES)[number];

export const CATEGORY_LABELS: Record<CategoryCode, string> = {
  PAIN: "Pain",
  VIENNOISERIE: "Viennoiserie",
  PATISSERIE: "Pâtisserie",
  AUTRE: "Autre",
};

export const UNITS = ["KG", "PIECES"] as const;
export type UnitCode = (typeof UNITS)[number];
export const UNIT_LABELS: Record<UnitCode, string> = { KG: "kg", PIECES: "pièces" };

export type TransportModeCode = "VELO_CARGO" | "UTILITAIRE_ELEC";
export const TRANSPORT_LABELS: Record<TransportModeCode, string> = {
  VELO_CARGO: "Vélo-cargo",
  UTILITAIRE_ELEC: "Utilitaire électrique",
};
export const DEFAULT_CAPACITY_KG: Record<TransportModeCode, number> = {
  VELO_CARGO: 80,
  UTILITAIRE_ELEC: 500,
};

export type DestinationTypeCode = "TRANSFORMATEUR" | "ASSOCIATION" | "METHANISATION";
export const DESTINATION_TYPE_LABELS: Record<DestinationTypeCode, string> = {
  TRANSFORMATEUR: "Transformateur",
  ASSOCIATION: "Association (don)",
  METHANISATION: "Méthanisation / compost",
};

export const STOP_STATUS_LABELS = {
  A_FAIRE: "À faire",
  COLLECTE: "Collecté",
  PARTIEL: "Collecte partielle",
  REFUSE: "Refusé",
  ABSENT: "Absent",
  ANNULE: "Annulé",
  REPORTE: "Reporté (capacité)",
} as const;

/** Statuts qui terminent un arrêt (il n'y a plus rien à faire dessus) */
export const FINAL_STOP_STATUSES = ["COLLECTE", "PARTIEL", "REFUSE", "ABSENT", "ANNULE", "REPORTE"] as const;

/** Statuts pour lesquels un motif est obligatoire */
export const REASON_REQUIRED = ["PARTIEL", "REFUSE", "ABSENT", "ANNULE"] as const;

/** Motifs proposés au collecteur (liste fermée, utilisée aussi dans l'historique et les exports) */
export const STOP_REASONS: Record<string, string> = {
  FERME: "Boutique fermée",
  RIEN_A_REMETTRE: "Rien à remettre sur place",
  QUANTITE_DIFFERENTE: "Quantité différente de la déclaration",
  CAPACITE: "Place insuffisante dans le véhicule",
  NON_CONFORME: "Produit non conforme (état, odeur, emballage)",
  TEMPERATURE: "Température hors limite",
  ANNULE_BOULANGERIE: "Annulé par la boulangerie",
  ANNULE_ADMIN: "Annulé par l'administration",
  ECART_ESPECES: "Écart sur les espèces remises",
  AUTRE: "Autre motif (précisé en note)",
};

export const ROUTE_STATUS_LABELS = {
  PLANIFIEE: "Planifiée",
  EN_COURS: "En cours",
  TERMINEE: "Terminée",
} as const;

export const ISSUE_TYPE_LABELS = {
  COLLECTEUR_ABSENT: "Collecteur absent",
  QUANTITE_ERRONEE: "Quantité erronée",
  CORRECTION_DECLARATION: "Correction après l'heure limite",
  AUTRE: "Autre problème",
} as const;

export const ROLE_LABELS = { BAKERY: "Boulangerie", COLLECTOR: "Collecteur", ADMIN: "Admin", PICKER: "Retrait de paniers" } as const;

export type PieceToKg = Record<CategoryCode, number>;
export const DEFAULT_PIECE_TO_KG: PieceToKg = {
  PAIN: 0.25, // ~ une baguette
  VIENNOISERIE: 0.06, // ~ un croissant
  PATISSERIE: 0.12, // ~ une part / un éclair
  AUTRE: 0.15,
};
