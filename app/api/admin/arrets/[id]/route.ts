// Saisie de secours par l'administration : même traitement que pour le collecteur (voir la route collecteur),
// protégé par le middleware /api/admin ; l'audit indique l'administrateur.
export { POST } from "@/app/api/collecteur/arrets/[id]/route";
