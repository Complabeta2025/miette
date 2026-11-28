# Loopain — collecte mutualisée des invendus de boulangerie

MVP d'une application web pour organiser la **collecte quotidienne des invendus** de quelques boulangeries pilotes (Paris 11e et arrondissements voisins), afin de les donner, de les transformer (chapelure, croûtons, bière…) ou de les valoriser en méthanisation.

- **Boulangerie** : déclare ses invendus du soir en 2 ou 3 clics (ou « rien à déclarer » en 1 clic), consulte son historique et signale un problème.
- **Collecteur** : suit sa tournée optimisée (liste et carte), valide chaque enlèvement avec le poids réel, la température et le contrôle visuel. **Fonctionne hors ligne.**
- **Admin** : gère les boulangeries, les collecteurs et les destinations, affecte les collectes, suit les indicateurs, exporte le CSV et génère les récapitulatifs PDF mensuels.

> ⚠️ **Avertissement réglementaire**
> Loopain **aide à la traçabilité**, mais **ne remplace pas les obligations sanitaires** des boulangeries, du collecteur et des destinataires : plan de maîtrise sanitaire / HACCP, règles d'hygiène du transport de denrées, contrôles de la DDPP, règles propres au don alimentaire. La case « contrôle visuel » et le relevé de température sont des aides simplifiées, pas une procédure HACCP complète. Le récapitulatif PDF est un **document informatif, non fiscal** : ce n'est pas un reçu fiscal de don.

---

## Démarrage rapide (développement local)

Prérequis : Node.js 20 ou plus, pnpm (`corepack enable`) et PostgreSQL 16 (via Docker ou installé localement).

```bash
cp .env.example .env
```

Dans `.env`, remplacez au minimum `AUTH_SECRET`. Pour générer une valeur :

```bash
openssl rand -base64 32
```

Démarrez PostgreSQL avec Docker (vous pouvez aussi utiliser une base locale, voir `DATABASE_URL`) :

```bash
docker compose up -d db
```

Installez les dépendances, appliquez les migrations et chargez les données de démo :

```bash
pnpm install
```

```bash
pnpm db:migrate
```

```bash
pnpm db:seed
```

Lancez l'application :

```bash
pnpm dev
```

Ouvrez ensuite http://localhost:3000.

> Le service worker (mode hors ligne) n'est actif qu'en production. Pour le tester, utilisez `pnpm build && pnpm start`.

### Tout dans Docker

```bash
cp .env.example .env
```

```bash
docker compose --profile app up --build
```

Puis, une seule fois, chargez les données de démo :

```bash
docker compose exec app node node_modules/tsx/dist/cli.mjs prisma/seed.ts
```

## Comptes de démo

Tous les comptes ont le mot de passe **`miette2026`**.

| Rôle | Email | Remarque |
|---|---|---|
| Admin | `admin@miette.test` | |
| Collecteur (vélo-cargo, 80 kg) | `collecteur@miette.test` | Une tournée du jour est déjà planifiée |
| Boulangerie | `roquette@miette.test` | Au Fournil de la Roquette, 75011 (fermée le mercredi) |
| Boulangerie | `oberkampf@miette.test` | La Mie d'Oberkampf, 75011 (fermée le mardi) |
| Boulangerie | `petrin@miette.test` | Maison Pétrin, 75011 (fermée le dimanche) |
| Boulangerie | `canal@miette.test` | Le Levain du Canal, 75010 (fermée le lundi) |
| Boulangerie | `aligre@miette.test` | Le Pain d'Aligre, 75012 (fermée le jeudi) : **n'a pas encore déclaré aujourd'hui** |

Toutes les enseignes, personnes et destinations sont fictives. Les adresses sont de vraies rues, avec des coordonnées approximatives.

**Contenu du seed :**
- 31 jours d'historique ;
- des volumes plus forts le lundi et le week-end ;
- environ 8 % de jours « rien à déclarer » et quelques passages manqués ;
- une journée qui dépasse la capacité du vélo-cargo (alerte visible dans *Tournées* sur ce jour) ;
- 2 signalements ;
- 4 destinations : 1 transformateur, 2 associations et 1 méthanisation.

> 💡 **Tester une déclaration après 17h** : l'heure limite est de 17h, comme demandé. Après cette heure, l'écran boulangerie est verrouillé, ce qui est le comportement attendu. Pour tester quand même, passez l'heure limite d'une boulangerie à 23:59 dans *Admin → Boulangeries*.

## Parcours à tester

1. **Boulangerie** (sur mobile) : connectez-vous avec `aligre@…`, touchez « Pain » (la quantité habituelle est pré-remplie), puis « Envoyer ma déclaration ». La tournée planifiée du jour est recalculée automatiquement.
2. **Collecteur** : la liste des arrêts suit l'ordre optimisé. Ouvrez la carte, puis « Arrêt suivant » → Collecté → saisissez le poids, la température et le contrôle visuel → Valider. Pour essayer le mode hors ligne, coupez le réseau (mode avion ou DevTools → Offline), validez un arrêt, puis rétablissez le réseau : la synchronisation se fait toute seule.
3. **Admin** : depuis le tableau de bord, allez dans Affectation (« Pré-remplir les destinations manquantes »), puis Collectes → Exporter en CSV, puis Rapports PDF. Vérifiez enfin l'intégrité du Journal.

## Variables d'environnement

| Variable | Obligatoire | Rôle |
|---|---|---|
| `DATABASE_URL` | oui | Connexion PostgreSQL |
| `AUTH_SECRET` | oui | Secret de signature des sessions (Auth.js) |
| `AUTH_TRUST_HOST` | conseillé | `true` en local ou derrière un proxy |
| `APP_URL` | non | URL publique, utilisée dans les liens des emails |
| `RESEND_API_KEY` | non | Envoi réel des emails via Resend. Sans clé, les emails sont écrits dans la console et dans `.mail-outbox/` |
| `EMAIL_FROM` | non | Expéditeur des emails |
| `CRON_SECRET` | oui pour les rappels | Protège `/api/cron/rappels` |
| `OSRM_URL` | non | Serveur OSRM (profil vélo ou voiture) pour des distances routières réelles. Sans valeur : vol d'oiseau × coefficient de détour |
| `UPLOAD_DIR` | non | Dossier des photos (`./uploads` par défaut) |

Aucun secret n'est écrit en dur dans le code. Seul `.env.example` est versionné.

## Rappels et génération automatique des tournées

Il faut appeler `/api/cron/rappels` toutes les 5 à 15 minutes, par exemple avec un cron système, Vercel Cron ou un *scheduled machine* sur Fly.io :

```bash
curl -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/rappels
```

Cet appel :
- envoie un rappel par email aux boulangeries qui n'ont pas déclaré, 30 minutes avant leur heure limite (durée paramétrable). Les boulangeries fermées ce jour-là ne sont pas relancées, et chaque rappel n'est envoyé qu'une fois par jour ;
- génère la tournée du jour une fois l'heure limite passée, si elle n'existe pas encore.

La tournée est aussi générée à l'ouverture de l'écran collecteur après l'heure limite, et l'admin peut la (re)calculer à tout moment tant qu'elle n'a pas démarré.

## Tests

```bash
pnpm test
```

Lance les tests unitaires Vitest (44 tests) : routage, heure de Paris, conversion, CO₂, statistiques, rappels, file hors ligne, CSV, validation et chaîne d'audit.

```bash
pnpm e2e
```

Lance les tests Playwright (12 tests) : un parcours par rôle, plus l'authentification, les exports, l'immutabilité du journal et le mode hors ligne. La commande fait d'abord un build.

Les tests e2e utilisent une **base dédiée** (`miette_test` par défaut, modifiable avec `E2E_DATABASE_URL`). Cette base est réinitialisée par le seed avant chaque exécution, et vos données de démo ne sont jamais touchées. Créez-la une fois :

```bash
docker compose exec db createdb -U miette miette_test
```

## Architecture

```
app/
  connexion/              connexion (Auth.js, identifiants)
  boulangerie/            « Ce soir », historique, signaler (mobile-first)
  collecteur/             tournée, carte, arret/[id] (PWA, hors ligne)
  admin/                  tableau de bord, tournées, affectation, collectes, rapports,
                          boulangeries, utilisateurs, destinations, signalements, journal, paramètres
  api/                    enlèvements (synchro), export CSV, PDF, photos, cron
lib/
  domain/                 logique métier pure, testée : routing, time, co2, stats, csv, reminders…
  services/               accès aux données et règles applicatives (Prisma)
  validation/             schémas Zod partagés
  routing/                matrice de distances (OSRM ou haversine)
  notifications/          emails (Resend ou stub local)
  storage/                photos (disque local, interface remplaçable)
  client/                 file de synchronisation hors ligne (IndexedDB), compression photo
  pdf/                    gabarit du récapitulatif mensuel
prisma/                   schéma, migrations (dont le trigger append-only), seed
public/sw.js              service worker
e2e/, tests/              Playwright, Vitest
```

### Modèle de données

`User` (rôle BAKERY, COLLECTOR ou ADMIN) · `Bakery` · `Collector` (mode de transport, capacité) · `Destination` (TRANSFORMATEUR, ASSOCIATION ou METHANISATION) · `Settings` · `PickupDeclaration` (une ligne par catégorie et par jour, ou une ligne « rien ») · `Route` · `PickupStop` (statut, heure, température, contrôle visuel, photo, note) · `Collection` (poids réel par catégorie et destination) · `Issue` · `AuditLog`.

**Traçabilité :** chaque enlèvement enregistre la date et l'heure, la boulangerie, le collecteur, le poids par catégorie, la destination, la température et le contrôle visuel. Chaque événement va dans `AuditLog` :
- un **trigger PostgreSQL** refuse tout `UPDATE` et `DELETE` sur cette table ;
- chaque ligne est **chaînée à la précédente par SHA-256**. *Admin → Journal → Vérifier l'intégrité* recalcule la chaîne.

### Optimisation de tournée

L'optimisation se fait en deux temps :
1. **Répartition entre collecteurs** par balayage angulaire autour du dépôt, en remplissant chaque véhicule jusqu'à sa capacité.
2. **Ordre de passage** de chaque tournée : plus proche voisin, puis amélioration 2-opt, avec départ et retour au dépôt.

Les distances viennent d'OSRM si `OSRM_URL` est défini, sinon du calcul haversine multiplié par un coefficient de détour (1,3 en vélo, 1,4 en utilitaire). Le calcul tient sans difficulté 50 boulangeries et 4 collecteurs : un test le vérifie en moins de 2 s, en pratique quelques millisecondes.

### Choix techniques et écarts par rapport à la stack proposée

| Proposé | Retenu | Pourquoi |
|---|---|---|
| shadcn/ui | Composants **dans le style shadcn** (`components/ui`, cva + tailwind-merge) écrits à la main | Seuls 5 composants simples étaient nécessaires. Ils sont copiés dans le dépôt comme avec shadcn, sans dépendre de sa CLI ni de son registre |
| PWA (next-pwa / Serwist) | **Service worker écrit à la main** (`public/sw.js`, environ 120 lignes) | Contrôle précis (réseau d'abord pour les pages collecteur, préchargement de la tournée et de ses scripts), sans plugin de build lié à une version de Next |
| API routes ou NestJS | **Server Actions + route handlers** Next.js, validation Zod | Un seul dépôt et un seul déploiement, ce qui suffit largement à cette échelle |
| Auth.js ou Clerk | **Auth.js v5**, identifiants email + mot de passe (bcrypt), session JWT | Aucun service tiers, compatible RGPD, fonctionne hors ligne en local |
| MapLibre ou Leaflet | **Leaflet** + tuiles OpenStreetMap | Le plus simple pour un MVP |
| — | `@react-pdf/renderer` pour les PDF | Génération côté serveur sans navigateur headless |
| — | Next.js **15.5** et Prisma **6** | Dernières versions stables et éprouvées de leurs branches (Next 16 et Prisma 7 changent la configuration en profondeur) |

## Design

- Interface claire et aérée : fond blanc, une seule police (Inter, hébergée localement, sans appel à Google), une touche de couleur croûte et un jaune beurre pour les quantités.
- Écran « Ce soir » du boulanger : carrousel d'assiettes (rotation lente, transitions douces entre catégories, titres qui glissent sous un masque, chiffre qui défile). Les animations sont désactivées automatiquement si l'appareil demande à réduire les mouvements.
- Visuels produits dans `public/images/produits/` (pain, viennoiseries, pâtisseries, autre) : série homogène créée pour le projet (même assiette, même angle, même lumière, fond transparent). Ils peuvent être remplacés par des photos réelles des boulangeries partenaires en gardant le même cadrage (assiette centrée, vue de dessus, PNG/WebP transparent, carré).
- Le nom du produit est centralisé dans `lib/brand.ts`.

## Prévision des invendus

Chaque boulangerie dispose d'une page **Prévision** : invendus attendus pour le prochain jour d'ouverture (arrondis au demi-kilo), fourchette probable, explication chiffrée, répartition par catégorie et réduction de production suggérée (prudente : 80 % de l'excédent attendu au-delà de 0,5 kg).

**Signaux utilisés** : jour de la semaine, tendance des dernières semaines, température maximale, pluie, jours fériés (calculés hors ligne), veilles de fériés et ponts. Le poids pesé par le collecteur sert de vérité de terrain, à défaut l'estimation déclarée.

**Trois modèles mis en concurrence** (`lib/domain/forecast.ts`) : habitudes de la semaine, habitudes + tendance, habitudes + tendance + régression ridge sur la météo et le calendrier. Chaque jour récent est re-prédit « pas à pas » avec les seules données qui le précédaient ; on garde le modèle qui se trompe le moins, et à égalité le plus simple.

**La précision affichée est mesurée, jamais promise.** L'objectif est une erreur moyenne d'au plus **0,5 kg** ; l'écran indique l'erreur réellement constatée et n'annonce « objectif atteint » que si elle est tenue sur au moins 7 jours de rétro-test. Chaque prévision affichée est enregistrée (`Forecast`), ce qui permet de comparer ensuite aux invendus réels (*Admin → Prévisions*).

> ⚠️ **À savoir sur l'objectif de ±0,5 kg** : sur des données synthétiques très propres (bruit de ±0,35 kg), le calcul atteint l'objectif avec environ 6 mois d'historique, pas avant (tests dans `tests/forecast.test.ts`). Sur de vraies données, plus bruitées, l'erreur sera plus élevée au début. Il faut au minimum 14 jours de déclarations avant qu'une prévision soit proposée. Les données de démonstration (30 jours fictifs, avec une météo fictive) ne permettent pas d'atteindre l'objectif : c'est volontaire, la démonstration ne doit pas flatter la précision.

**Météo** : [Open-Meteo](https://open-meteo.com) (gratuit, sans clé, sans traceur). Seule la position de la boulangerie arrondie à environ 1 km est envoyée. `WEATHER_PROVIDER=off` coupe tout appel réseau : le modèle se rabat alors sur les habitudes. En développement, la météo de la démo est synthétique (`source = demo`) et remplacée par la vraie dès qu'elle est disponible.

**Mise à jour quotidienne** : appeler `/api/cron/previsions` (même secret `CRON_SECRET` que les rappels) en fin d'après-midi.

**Pistes pour aller plus loin** : vacances scolaires (zone C pour Paris), événements locaux (marchés, matchs), production réelle déclarée chaque jour (pour recommander une quantité exacte à produire), précision par catégorie.

## Paiement et ventes

Pour chaque catégorie, la boulangerie choisit **don gratuit** ou **vente** (prix au kilo ou à la pièce). Le règlement se fait **uniquement en espèces, remis en main propre par le collecteur lors de l'enlèvement** : c'est indiqué au boulanger au moment de saisir un prix, au collecteur (« à remettre en espèces ») et sur le récapitulatif PDF. L'appli ne gère ni paiement en ligne ni suivi de la remise des espèces ; les montants sont des montants déclarés, présentés à titre indicatif et sans valeur de facture.

## Photos

La photo d'une déclaration ou d'un enlèvement peut être **prise avec la caméra** du téléphone (la caméra ne s'ouvre qu'après un clic sur « Autoriser la caméra », l'écran explique pourquoi, elle s'éteint dès la photo prise ou la fenêtre fermée) ou **choisie dans la galerie**. Dans les deux cas, la photo est ré-encodée avant l'envoi : métadonnées et position GPS sont supprimées. La caméra exige une connexion sécurisée (https ; `localhost` convient en développement).

## RGPD et données personnelles

- Minimum de données : nom, email et téléphone professionnels du contact de la boulangerie, nom et email des collecteurs. Aucune donnée client final.
- **Aucun traceur ni analytics tiers.** Seuls services externes : les tuiles OpenStreetMap (carte du collecteur uniquement, qui reçoivent l'IP du navigateur) et, de façon optionnelle, le géocodage public de l'IGN (Géoplateforme, appelé côté serveur avec l'adresse de la boulangerie) et Resend pour les emails.
- Les photos ne sont servies qu'aux utilisateurs connectés.
- Les pages mises en cache sur le téléphone du collecteur sont effacées à la déconnexion.
- Le journal d'audit est immuable : pour un droit à l'effacement, il faudra pseudonymiser l'acteur (identifiant interne) plutôt que supprimer la ligne. Ce point est à formaliser.

## Hypothèses retenues

- Ville pilote : **Paris 11e et limitrophes**. Dépôt (point de départ et d'arrivée) dans le 11e, modifiable dans les paramètres.
- 5 boulangeries, **1 collecteur en vélo-cargo (80 kg)** et 1 tournée par jour. Heure limite de déclaration **17h**, créneau de passage **17h30–19h30** (paramétrables par boulangerie).
- Français uniquement, fuseau **Europe/Paris**, euro. Pas de paiement ni de facturation : le service est gratuit pour les pilotes.
- Conversion pièces → kg par défaut : pain 0,25 kg, viennoiserie 0,06 kg, pâtisserie 0,12 kg, autre 0,15 kg (paramétrable).
- CO₂ évité : **2,0 kg CO₂e par kg** collecté (ordre de grandeur pour du pain détourné du gaspillage), moins les émissions du transport (0 pour le vélo-cargo, 0,05 kg/km pour l'utilitaire électrique). Hypothèses indicatives, toutes modifiables dans *Paramètres*.
- Taux d'invendus : calculé seulement si la boulangerie indique sa **production moyenne** (kg par jour) dans son historique.
- La destination de chaque collecte est affectée **par l'admin**, pas par le collecteur.
- Un seul dépôt pour tous les collecteurs. Les photos sont stockées sur le disque local.
- Après l'heure limite, ou dès que la tournée a démarré, la déclaration n'est plus modifiable : les corrections passent par « Signaler un problème » ou par la correction du poids réel côté admin.
- Rappels par **email seulement** (pas de Web Push, peu fiable sur iOS pour un MVP).

## Limites connues

- **Hors ligne :** seul l'espace collecteur fonctionne hors ligne, et seulement pour les pages ouvertes ou préchargées une fois en ligne (la tournée est préchargée à l'ouverture de la liste). La carte a besoin du réseau la première fois. Il faut être connecté pour se connecter.
- Si la session expire pendant une saisie hors ligne, les enlèvements restent dans la file et partent après reconnexion **avec le même compte**.
- Le tracé de la carte est à vol d'oiseau. Le guidage passe par Google Maps ou Waze.
- Le géocodage d'adresse dépend du service public de l'IGN. En cas d'échec, on saisit les coordonnées à la main.
- Pas de mot de passe oublié en libre-service : l'admin réinitialise le mot de passe.
- Le PDF est généré à la demande, boulangerie par boulangerie. Il n'y a pas d'envoi automatique en fin de mois.
- L'heure des enlèvements est celle de l'appareil du collecteur, ce qui est voulu pour le hors ligne.
- Le Dockerfile n'a pas pu être construit dans l'environnement de développement (pas de démon Docker). L'application a été vérifiée avec `pnpm build && pnpm start` sur PostgreSQL 16.

## Ce qui reste à faire (suggestions)

1. Envoi automatique des récapitulatifs mensuels par email, et lien de consultation pour chaque boulangerie.
2. Mot de passe oublié, ou lien magique par email (Auth.js + Resend).
3. Plusieurs tournées par jour, plusieurs dépôts, fenêtres horaires dures dans l'optimisation (VRPTW), et déplacement manuel des arrêts.
4. Stockage des photos sur S3/R2, et purge automatique après N mois.
5. Exports par destination (bons de livraison transformateur, attestations association) et suivi des quantités livrées.
6. Notifications Web Push et SMS, en complément de l'email.
7. Pseudonymisation dans le journal d'audit, et registre RGPD.
8. Déploiement : Vercel (avec Neon ou Supabase pour PostgreSQL, Vercel Cron pour les rappels, Blob pour les photos) ou Fly.io (image Docker fournie, volume pour `uploads/`).

## Scripts

| Commande | Effet |
|---|---|
| `pnpm dev` | Serveur de développement |
| `pnpm build` et `pnpm start` | Build et serveur de production |
| `pnpm lint` | Vérification TypeScript |
| `pnpm test` | Tests unitaires |
| `pnpm e2e` | Build puis tests Playwright (base `miette_test`) |
| `pnpm db:migrate` | Applique les migrations |
| `pnpm db:seed` | Recharge les données de démo (efface la base) |
| `pnpm db:reset` | Recrée la base, puis migrations et seed |


## Pilote : périmètre, modules et exploitation

- **Prévision des invendus : désactivée** (`FORECAST_ENABLED` absent). Menus, pages, tâche planifiée, appels météo et saisie de
  production sont retirés ; les données déjà enregistrées sont conservées. Pour la réactiver : `FORECAST_ENABLED=true`.
- **Capacité du vélo (80 kg)** : au-delà, la tournée est découpée en rotations (retour au dépôt), jamais chargée au-delà de la
  limite ; un arrêt plus lourd que le vélo est « reporté » et bloque la validation du plan jusqu'à décision de l'admin.
- **Espèces** : montant dû calculé côté serveur sur les quantités réellement prises (kg pesés ou pièces), arrondi au centime
  (moitié vers le haut) ; espèces remises obligatoires, tout écart expliqué en note.
- **Légal** : pages en brouillon contrôlé tant que `LEGAL_*` n'est pas complet (jamais publiées en production incomplètes) ;
  voir `docs/LEGAL-A-VALIDER.md`. **Hébergement et exploitation** : `HOSTING.md`.
- **Qualité** : `pnpm lint` (ESLint + TypeScript), `pnpm test` (Vitest), `pnpm e2e` (Playwright, faux serveur Resend inclus).
  Les tests du module de prévision s'exécutent avec `E2E_FORECAST=1`.
