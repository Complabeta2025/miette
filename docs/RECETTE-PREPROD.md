# Recette fonctionnelle de la préproduction (données fictives)

Préproduction privée sur VPS Hostinger (Docker Compose, accès par tunnel SSH). L'accès au tableau de bord administrateur
ne vaut **pas** validation de la recette : ce document décrit comment la jouer, avec les contrôles métier réels.

## À ne jamais faire sur la préproduction

- **Ne lancez ni `pnpm db:seed` ni `pnpm db:reset`** : le jeu de démonstration vide la table des utilisateurs (donc votre
  administrateur) et recrée des comptes aux mots de passe connus. Les scripts ci-dessous ne vident rien.

## Ce que font les scripts (`scripts/recette/`)

| Script | Rôle |
|--------|------|
| `seed-recette.ts` | Ajoute **RECETTE-01 à RECETTE-05** (boutiques fictives, adresses fictives à Paris 11e), le collecteur **RECETTE-CARGO** (vélo-cargo, 80 kg) et la destination **RECETTE-DEST (fictive)**, avec un compte par boutique et un pour le collecteur. |
| `run-scenarios.ts` | Joue **JDD-01 à JDD-09** et imprime, pour chacun, étapes, résultat attendu, résultat observé. |

Garanties (testées, voir « Preuves ») :
- **N'ajoute que des données `RECETTE-…`** et ne supprime aucune table. Votre administrateur et vos données existantes ne sont pas modifiés (empreinte de son mot de passe identique avant/après).
- **Relançable sans doublons** : boutiques retrouvées par nom, comptes par e-mail ; chaque scénario repart de zéro **sur son propre jour** (il n'efface que les tournées de RECETTE-CARGO et les déclarations, fermetures et signalements des boutiques RECETTE-…). Le journal d'audit, inaltérable, conserve l'historique de chaque exécution.
- **Refuse de s'exécuter hors préproduction** : exige `APP_ENV=preproduction` (déjà dans votre `.env`), `RECETTE_CONFIRM=OUI`, et refuse si la base contient les comptes de démonstration `@miette.test`.
- **Mots de passe générés à l'exécution** (un par compte, affichés une seule fois, renouvelés à chaque exécution), jamais écrits dans le dépôt. Adresses de comptes en `@recette.loopain.invalid` (domaine réservé : aucun e-mail réel possible) ; aucune adresse e-mail de boutique : aucun rappel réel.
- **Les actions passent par la couche de services de l'application** (celle qu'appellent les écrans) : mêmes validations, verrous (17 h Paris, capacité, espèces, doublons) et audit. **L'horloge du VPS n'est jamais changée** : les heures « 16:30 » et « 17:30 Paris » sont des instants simulés transmis aux services. JDD-09 passe de plus par le **vrai serveur HTTP** (connexion réelle, lecture de la photo).
- Prérequis contrôlé : **RECETTE-CARGO doit être le seul collecteur actif** (sinon la charge serait répartie entre véhicules). Si vous avez créé un autre collecteur, désactivez-le pendant la recette : le script refuse sinon.

## Commande exacte à lancer sur le VPS

Le fichier `compose.test-local.yml` n'existe **pas dans le dépôt** : il est propre à votre VPS. La commande l'utilise s'il est présent.

```bash
cd ~/loopain && git fetch origin pilot/collecte-loopain && git checkout pilot/collecte-loopain && git pull --ff-only
cd ~/loopain/deploy

# docker compose avec docker-compose.prod.yml, plus compose.test-local.yml s'il existe
dc() { docker compose -f docker-compose.prod.yml $([ -f compose.test-local.yml ] && echo "-f compose.test-local.yml") "$@"; }

# 1. Copier les scripts DANS le conteneur de l'application (l'image n'est pas modifiée ; ils vivent dans /app/scripts)
dc cp ../scripts/recette app:/app/scripts/recette

# 2. Créer comptes et référentiels de recette (mots de passe affichés une seule fois : fichier protégé hors dépôt)
RUN='node_modules/.bin/tsx --tsconfig /app/tsconfig.json --conditions react-server'
( umask 077; dc exec -T -w /app -e RECETTE_CONFIRM=OUI app $RUN scripts/recette/seed-recette.ts | tee ~/recette-identifiants.txt )

# 3. Jouer les scénarios et conserver le compte rendu
dc exec -T -w /app -e RECETTE_CONFIRM=OUI app $RUN scripts/recette/run-scenarios.ts | tee ~/recette-resultats-$(date +%F-%H%M).md
```

Code de sortie : 0 si tous les contrôles sont conformes, 1 s'il y a un écart, 2 si le script refuse de s'exécuter (message explicite).
Pour tout rejouer : relancer l'étape 3 (l'étape 2 renouvelle les mots de passe, à ne refaire que si besoin).

Consulter ensuite les données **dans l'interface** (tunnel SSH, `http://localhost:3000`) : « Tournées » avec le sélecteur de jour
(`2026-11-16` à `2026-11-22`), « Collectes », « Signalements », « Journal », « Plan de secours ». Les comptes RECETTE-0N permettent de voir la
même donnée côté boulangerie (Historique) et côté collecteur.

## Calendrier des journées de recette (un jour par scénario de tournée)

| Jour | Scénario |
|------|----------|
| 2026-11-16 | JDD-01 Don, puis JDD-09 Confidentialité (photo de RECETTE-01) |
| 2026-11-17 | JDD-02 Vente partielle |
| 2026-11-18 | JDD-03 Deux rotations |
| 2026-11-19 | JDD-04 Arrêt trop lourd |
| 2026-11-20 | JDD-05 Pesée excessive |
| 2026-11-21 | JDD-06 Zéro, oubli, fermeture |
| 2026-11-22 | JDD-07 Correction après 17 h |
| — | JDD-08 Hors ligne : manuel sur téléphone |

(`RECETTE_FIRST_DAY=AAAA-MM-JJ` décale le bloc de 7 jours ; il doit être entièrement passé.)

## Limite de 17 h (Paris) sans changer l'horloge

Cas **avant** : à 16 h 30 Paris, une déclaration est acceptée (JDD-01 à JDD-07). Cas **après** : à 17 h 30 Paris, la même boutique ne peut plus
modifier sa déclaration (JDD-07, « L'heure limite (17:00) est passée »), et la correction passe par la demande validée par l'administration. Contrôle
supplémentaire **en temps réel**, sans rien modifier : avec RECETTE-01 dans l'interface, un jour d'ouverture, essayer de déclarer à 16 h 55
puis à 17 h 05 (heure de Paris).

## Scénarios : étapes, résultat attendu, résultat observé

« **Observé (bac à sable)** » = sortie réelle des scripts sur une base jetable le 28/11/2026 (43/43 contrôles conformes, deux passages successifs
identiques à l'audit près). « **Observé (VPS)** » = **à renseigner** avec la sortie de l'étape 3 : je n'ai aucun accès à votre VPS et n'ai donc rien observé dessus.
Détail complet : `docs/recette-resultats-bac-a-sable.md`.

| ID | Étapes | Résultat attendu | Observé (bac à sable) | Observé (VPS) |
|----|--------|------------------|-----------------------|---------------|
| **JDD-01** Don | RECETTE-01 déclare 12 kg de pain en don (avec photo) → tournée générée → le collecteur enregistre « Collecté » 12 kg | Arrêt collecté, 12 kg dans l'historique, 0 € dû | Conforme : COLLECTE, 12 kg, 0,00 € | à renseigner |
| **JDD-02** Vente partielle | RECETTE-02 déclare 20 viennoiseries à 0,90 € → collecte partielle : 12 pièces, 1,5 kg, 10 € remis (sans motif, puis sans explication de l'écart, puis complet) → même envoi rejoué | 18 € déclarés, 10,80 € dus, 0,80 € d'écart ; motif exigé ; rejeu sans doublon | Conforme : 18,00 € ; refus sans motif ; refus sans explication d'écart ; PARTIEL, 10,80 € dus, 10,00 € remis, écart 0,80 € ; rejeu = doublon reconnu, 1 ligne de collecte, 0 entrée d'audit ajoutée | à renseigner |
| **JDD-03** Deux rotations | Quatre boutiques déclarent 30 + 25 + 25 + 20 kg → tournée → validation du plan | 100 kg en deux rotations, chacune ≤ 80 kg | Conforme : 100 kg, 2 rotations (70 kg + 30 kg), plan validé | à renseigner |
| **JDD-04** Arrêt trop lourd | RECETTE-05 déclare 100 kg (RECETTE-01 : 10 kg) → tournée → tentative de validation → annulation de l'arrêt → validation | Arrêt reporté, validation bloquée jusqu'à son traitement | Conforme : REPORTE ; validation refusée (« RECETTE-05 est reporté faute de place… ») ; validée après annulation ; annulation dans l'audit | à renseigner |
| **JDD-05** Pesée excessive | RECETTE-01 déclare 70 kg (80 kg libres) → le collecteur tente 95 kg | Pesée refusée par le serveur, rien d'enregistré | Conforme : « 409 Place insuffisante : 80 kg restants, 95 kg pesés » ; 0 ligne de collecte ; arrêt toujours à faire | à renseigner |
| **JDD-06** Zéro, oubli, fermeture | Le même jour : RECETTE-02 « Rien à remettre », RECETTE-03 ne déclare rien, RECETTE-04 en fermeture exceptionnelle | Trois situations distinctes ; pas de rappel pour la fermeture | Conforme : RIEN / MANQUANTE / fermée ; rappel de 16 h 40 : non / oui / non | à renseigner |
| **JDD-07** Correction après 17 h | RECETTE-01 déclare 8 kg à 16 h 30 → à 17 h 30 modification refusée → demande de correction (+2 kg) → l'administration applique | Arrêt à 10 kg après validation ; correction dans l'audit | Conforme : modification directe refusée (heure limite) ; arrêt 10 kg ; déclaration 10 kg ; 1 entrée d'audit ; demande RESOLU | à renseigner |
| **JDD-08** Hors ligne | RECETTE-CARGO sur téléphone : mode avion → « Collecté » → bandeau « sur cet appareil, en attente d'envoi » → réseau rétabli → « synchronisé » | Enregistré sur l'appareil, puis synchronisé une seule fois | **Non joué** : exige un vrai téléphone. Simulation automatique de coupure réseau et de session expirée réussie dans `e2e/hors-ligne.spec.ts` (CI) | **à tester sur téléphone** |
| **JDD-09** Confidentialité | Connexion réelle en RECETTE-03, RECETTE-01, RECETTE-CARGO ; chacun ouvre la photo jointe à la déclaration de RECETTE-01 | Refus pour l'autre boulangerie ; accès pour le collecteur de la tournée | Conforme : sans connexion 401 ; RECETTE-01 200 (image/jpeg) ; RECETTE-03 **404** (refus sans révéler l'existence du fichier) ; RECETTE-CARGO 200 (image/jpeg) | à renseigner |

Contrôle final automatique : chaîne d'audit intacte (hachage vérifié sur tout le journal).

## Preuves de la base jetable (28/11/2026)

- Trois refus vérifiés : sans `APP_ENV` ; sans `RECETTE_CONFIRM` ; sur une base contenant les comptes de démonstration (« 7 compte(s) … détecté(s) »). Refus aussi s'il existe un autre collecteur actif.
- Administrateur existant : 1 → 1, **empreinte de son mot de passe identique** après préparation, après relance et après les scénarios. Comptes : 1 → 7, boutiques : 0 → 5, puis **inchangés à la relance** ; lignes de données identiques après deux exécutions complètes des scénarios.
- Mots de passe des comptes RECETTE : identiques avant/après les scénarios (JDD-09 les remplace brièvement par des valeurs temporaires, puis les restaure).
- Scripts testés **placés dans le répertoire de l'application** (comme dans le conteneur) : copiés hors de ce répertoire, ils ne retrouvent pas les modules (`bcryptjs`…), d'où la copie dans `/app/scripts/recette`.

## Ce qui reste hors de cette recette

Accès HTTPS public ; e-mails réels (domaine vérifié, SPF/DKIM) ; sauvegarde et restauration **sur le VPS** (`HOSTING.md` §5) ; JDD-08 sur téléphone ; essais iPhone/Android réels (caméra, clavier) ; informations légales et protocole alimentaire.
