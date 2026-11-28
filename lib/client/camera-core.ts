/** Logique de la caméra, sans dépendance au navigateur (testée par Vitest) */

export type CameraProblem = "denied" | "no-camera" | "busy" | "insecure" | "unsupported" | "other";

/** Traduit l'erreur renvoyée par getUserMedia en un problème que l'on sait expliquer */
export function classifyCameraError(err: unknown): CameraProblem {
  const name = typeof err === "object" && err && "name" in err ? String((err as { name: unknown }).name) : "";
  switch (name) {
    case "NotAllowedError":
    case "PermissionDeniedError":
    case "SecurityError":
      return "denied";
    case "NotFoundError":
    case "DevicesNotFoundError":
    case "OverconstrainedError":
      return "no-camera";
    case "NotReadableError":
    case "TrackStartError":
    case "AbortError":
      return "busy";
    default:
      return "other";
  }
}

export const CAMERA_PROBLEM_TEXT: Record<CameraProblem, { title: string; help: string }> = {
  denied: {
    title: "L’accès à la caméra est bloqué",
    help: "Pour l’autoriser : touchez le cadenas (ou l’icône de réglages) à côté de l’adresse du site, choisissez « Autorisations », puis « Caméra : Autoriser ». Rechargez ensuite la page. Vous pouvez aussi choisir une photo dans votre galerie.",
  },
  "no-camera": {
    title: "Aucune caméra trouvée",
    help: "Cet appareil ne semble pas avoir de caméra disponible. Vous pouvez choisir une photo dans votre galerie.",
  },
  busy: {
    title: "La caméra est utilisée par une autre application",
    help: "Fermez l’autre application qui utilise la caméra (appel vidéo, autre onglet), puis réessayez.",
  },
  insecure: {
    title: "La caméra n’est disponible que sur une connexion sécurisée",
    help: "Ouvrez le site avec une adresse qui commence par https://. En attendant, choisissez une photo dans votre galerie.",
  },
  unsupported: {
    title: "Votre navigateur ne permet pas la prise de photo ici",
    help: "Mettez à jour votre navigateur, ou choisissez une photo dans votre galerie.",
  },
  other: {
    title: "Impossible d’ouvrir la caméra",
    help: "Réessayez, ou choisissez une photo dans votre galerie.",
  },
};

/** Réglages demandés : caméra arrière par défaut, résolution raisonnable, jamais de micro */
export function cameraConstraints(facing: "environment" | "user"): MediaStreamConstraints {
  return {
    audio: false,
    video: { facingMode: { ideal: facing }, width: { ideal: 1920 }, height: { ideal: 1440 } },
  };
}

/** Dimensions de la photo finale : le plus grand côté est ramené à `max` pixels */
export function fitWithin(width: number, height: number, max = 1280): { width: number; height: number } {
  if (width <= 0 || height <= 0) return { width: 0, height: 0 };
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

/** Nom de fichier horodaté (sans donnée personnelle) */
export function photoFileName(now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `photo-${now.getFullYear()}${p(now.getMonth() + 1)}${p(now.getDate())}-${p(now.getHours())}${p(now.getMinutes())}${p(now.getSeconds())}.jpg`;
}
