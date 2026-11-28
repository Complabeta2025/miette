# Recette du pilote : exigence / preuve / statut

Branche `pilot/collecte-loopain`. Données de démonstration (comptes `*@miette.test`, mot de passe `miette2026`).
Statuts : **Fait et testé** (test automatique exécuté), **Fait, non testé en réel** (code livré, vérification réelle impossible
ici), **Bloqué** (action externe requise), **À faire**. Le **GO pilote n'est PAS accordé** : voir « Bloquants » en bas.

## Commandes exécutées (28/11/2026) et résultats

| Commande | Résultat |
|----------|----------|
| `pnpm lint` (ESLint zéro avertissement + TypeScript) | OK |
| `pnpm test` (Vitest) | 99 tests réussis, 12 fichiers |
| `pnpm build` | OK |
| `playwright test` (Chromium mobile Pixel 7, prévision désactivée) | 59 réussis, 5 ignorés (tests du module prévision) |
| `E2E_FORECAST=1 playwright test e2e/prevision.spec.ts` | 5 réussis |
| `deploy/scripts/restore-test.sh` | Restauration vérifiée (volumes et empreintes identiques) |

## Matrice

| # | Exigence | Preuve | Statut |
|---|----------|--------|--------|
| 1 | Prévision désactivée par défaut (menus, URL, cron, météo, saisie de production), données conservées | `e2e/prevision.spec.ts` (3 tests « pilote »), `lib/features.ts` | Fait et testé |
| 2 | Capacité 80 kg : rotations, 100 kg, arrêt trop lourd reporté, validation bloquée | `tests/routing.test.ts`, `e2e/tournee-capacite.spec.ts` | Fait et testé |
| 3 | Pesée > place restante refusée côté serveur | `e2e/tournee-capacite.spec.ts` (409) | Fait et testé |
| 4 | Statuts collecté / partiel / refusé / absent / annulé avec motif, pas de faux zéro | `tests/sync-queue.test.ts`, `lib/validation/stop.ts` | Fait et testé |
| 5 | Espèces : dû sur quantités prises, arrondi explicite, écart motivé, rejeu sans doublon | `tests/pricing-accounts.test.ts`, e2e partiel/rejeu | Fait et testé |
| 6 | Pièces entières, vrai zéro « rien à remettre », fermeture exceptionnelle, correction après 17 h validée par l'admin | `e2e/boulangerie-pilote.spec.ts` | Fait et testé |
| 7 | Historique : statuts, kilos pesés, motifs, espèces | captures + code `bakery-stats.ts` | Fait et testé (vérif. visuelle) |
| 8 | Hors ligne : états « sur cet appareil / synchronisé / à reprendre », file cloisonnée par compte, session expirée jamais présentée comme succès | `e2e/hors-ligne.spec.ts`, test de cloisonnement | Fait et testé |
| 9 | Procédure de secours imprimable + ressaisie admin tracée | `e2e/tournee-capacite.spec.ts` (secours) | Fait et testé |
| 10 | Isolation rôles/boutiques : pages, API, médias | `e2e/medias.spec.ts`, `e2e/auth.spec.ts` | Fait et testé |
| 11 | Photos : vrai format, taille, EXIF/GPS supprimés, ré-encodage | `tests/storage.test.ts` | Fait et testé |
| 12 | Limitation des tentatives (connexion, inscription, réinitialisation) | `e2e/conformite.spec.ts` (verrouillage) | Fait et testé |
| 13 | Réinitialisation : lien à usage unique, expiré, réponse uniforme | `e2e/comptes.spec.ts`, `e2e/emails.spec.ts` | Fait et testé |
| 14 | Pages légales, CGU versionnées (version + date enregistrées), acceptation distincte des cookies | `e2e/conformite.spec.ts` | Fait et testé (contenu en brouillon) |
| 15 | Aucun traceur, aucune requête tierce, aucun stockage hors authentification | `e2e/conformite.spec.ts` | Fait et testé |
| 16 | E-mails : modèles FR HTML+texte, dédup, reprises bornées, panne sans perte, rebonds signés | `e2e/emails.spec.ts` (faux Resend) | Fait et testé avec simulacre |
| 17 | Livraison réelle des e-mails (activation, réinitialisation, rappel, annulation) | — | **Bloqué** : clé Resend + domaine vérifié (SPF/DKIM/DMARC) |
| 18 | Changement d'heure : limite 17 h et rappels | `tests/time.test.ts` | Fait et testé |
| 19 | Perf mobile (CPU ×4, 4G simulée, Playwright/CDP, pas Lighthouse) : LCP 2,46 s, CLS 0 sur /connexion (avant : 5,3 s) | mesure du 28/11 (script hors dépôt) | Fait ; marge faible ; mesure de laboratoire |
| 20 | INP ≤ 200 ms | — | **À faire** : mesure terrain après mise en ligne |
| 21 | Lighthouse officiel | tentative refusée par l'environnement | **Non réalisé** |
| 22 | CI (Node/pnpm verrouillés, lint, tests, build, e2e, restauration) | `.github/workflows/ci.yml` | Fait ; **non exécutée** (jamais lancée sur GitHub) |
| 23 | WebKit (iPhone) parcours critiques | `e2e/parcours-critiques.spec.ts`, projet gated `E2E_WEBKIT=1` | **Non exécuté ici** (WebKit absent) ; Chromium OK |
| 24 | Essai sur vrai Android et vrai iPhone (caméra, clavier, hors-ligne) | — | **À faire** (appareils physiques) |
| 25 | Sauvegarde/restauration chiffrées (RPO ≤ 24 h, RTO ≤ 4 h proposés) | `restore-test.sh` : local, < 1 s, volumes et empreintes identiques | Fait en local ; **à refaire sur Scaleway** |
| 26 | Déploiement Scaleway (Compose, Caddy, image épinglée, rollback) | `deploy/`, `HOSTING.md` | Fait ; **non déployé** (accès requis) |
| 27 | Préproduction vérifiée avec intégrations réelles | — | **Bloqué** : aucun serveur ni domaine |
| 28 | Coût complet actualisé | `HOSTING.md` §2 | Fait ; IPv4 et domaine à confirmer |
| 29 | Protocole alimentaire / périmètre produits validé | `docs/LEGAL-A-VALIDER.md` | **Bloqué** : validation propriétaire/DDPP |
| 30 | Mentions légales / CGV-convention (rôles dans la vente) | `docs/LEGAL-A-VALIDER.md` | **Bloqué** : informations juridiques manquantes |
| 31 | Renommage dépôt `miette` → `loopain` | l'ancien nom existe encore ; nouveau nom inaccessible | **Bloqué** : action administrateur GitHub |
| 32 | Captures étiquetées 360/390 px et 1440 px | `docs/captures/` (20 images) | Fait |

## Bloquants avant GO pilote

1. Informations légales, rôles dans la vente, protocole alimentaire (#29, #30).
2. Hébergement, domaine, Resend, clés de sauvegarde : aucune ressource créée (#17, #26, #27).
3. CI jamais exécutée sur GitHub ; WebKit et appareils réels non testés (#22 à #24).
4. Restauration à refaire sur l'infrastructure réelle (#25).
