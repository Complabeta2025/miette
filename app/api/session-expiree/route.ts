import { signOut } from "@/auth";

/** Ferme une session devenue invalide (compte supprimé ou désactivé) et renvoie à la connexion */
export async function GET() {
  await signOut({ redirectTo: "/connexion" });
}
