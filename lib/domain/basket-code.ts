import { randomInt } from "node:crypto";

/**
 * Code de retrait : 4 caractères tirés au hasard (côté serveur) dans un alphabet sans caractères qui se ressemblent.
 * Retirés : O et 0, I, L et 1, S, B et 8, Z. Reste 28 caractères, soit 614 656 codes possibles.
 * Ce n'est pas un secret fort : il n'est vérifié que pour UN panier réservé, de SA boulangerie, pendant SON créneau,
 * et les essais de saisie sont limités (voir `LIMITS.handoverBasket`).
 */
export const PICKUP_CODE_ALPHABET = "ABCDEFGHJKMNPQRTUVWXY2345679";
export const PICKUP_CODE_LENGTH = 4;

export function newPickupCode(random: (max: number) => number = randomInt): string {
  let code = "";
  for (let i = 0; i < PICKUP_CODE_LENGTH; i++) code += PICKUP_CODE_ALPHABET[random(PICKUP_CODE_ALPHABET.length)];
  return code;
}

/** Saisie du boulanger : majuscules ou minuscules, espaces et tirets ignorés */
export const normalizePickupCode = (input: string) => input.replace(/[\s-]/g, "").toUpperCase();

/** Format reconnu : 4 caractères de l'alphabet, ou ancien code à 10 caractères hexadécimaux (réservations déjà en cours) */
export function isPickupCodeFormat(code: string): boolean {
  return new RegExp(`^[${PICKUP_CODE_ALPHABET}]{${PICKUP_CODE_LENGTH}}$`).test(code) || /^[0-9A-F]{10}$/.test(code);
}
