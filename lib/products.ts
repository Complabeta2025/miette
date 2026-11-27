import type { CategoryCode } from "./domain/types";

/** Visuels et textes de présentation de chaque catégorie (écran « Ce soir », connexion) */
export const PRODUCT_VISUALS: Record<
  CategoryCode,
  { image: string; label: string; article: string; plural: string; desc: string }
> = {
  PAIN: {
    image: "/images/produits/pain.webp",
    label: "Pain",
    article: "Ce soir, du",
    plural: "Pain",
    desc: "Miches, baguettes, pains spéciaux.",
  },
  VIENNOISERIE: {
    image: "/images/produits/viennoiserie.webp",
    label: "Viennoiseries",
    article: "Ce soir, des",
    plural: "Viennoiseries",
    desc: "Croissants, pains au chocolat, brioches.",
  },
  PATISSERIE: {
    image: "/images/produits/patisserie.webp",
    label: "Pâtisseries",
    article: "Ce soir, des",
    plural: "Pâtisseries",
    desc: "Tartes aux fruits, éclairs, entremets.",
  },
  AUTRE: {
    image: "/images/produits/autre.webp",
    label: "Autre",
    article: "Ce soir,",
    plural: "Autre",
    desc: "Sandwichs, quiches, salés.",
  },
};
