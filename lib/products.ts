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

/** Variante allégée (480 px) d'un visuel produit, pour les écrans étroits (srcset) */
export const smallImage = (src: string) => src.replace(/\.webp$/, "-480.webp");
/** Attributs d'image responsive : 480 px sur téléphone, 900 px au-delà ; dimensions explicites (pas de décalage de mise en page) */
export const plateImgProps = (src: string, sizes = "(max-width: 1024px) 262px, 560px") => ({
  src: smallImage(src),
  srcSet: `${smallImage(src)} 480w, ${src} 900w`,
  sizes,
  width: 900,
  height: 900,
  decoding: "async" as const,
});
