# Préproduction Loopain : configuration exacte et coût (une seule instance)

**Rien n'est commandé ni modifié.** Aucune dépense, aucun DNS, aucun compte créé tant que vous n'avez pas donné votre accord.
Prix publics consultés le 28/11/2026, **hors taxes**, région Paris (PAR-1), facturation à l'heure (730 h ≈ 1 mois).

## 1. Image prête

| | |
|---|---|
| Image | `ghcr.io/complabeta2025/loopain:e941e7e803af55c47597e5af7cac0375695221fb` |
| Empreinte (digest) | `sha256:2ed4909b774d48d0ad614f7e51883cde1ada415a569825677ff9921e7f242549` |
| Commit | `e941e7e` (le code applicatif est **identique** au commit validé `0e99e0f` ; seule la définition du workflow d'image diffère) |
| CI | verte sur `0e99e0f` et sur `e941e7e` (exécution d'image : [run 46141229209](https://github.com/Complabeta2025/miette/actions/runs/46141229209)) |
| Téléchargement vérifié | oui : `docker pull` **par empreinte** depuis GHCR, cache vidé, révision de l'étiquette = commit |
| Démarrage vérifié | oui : base PostgreSQL vierge, 9 migrations appliquées, `/api/health` = 200, `/connexion` = 200, en-têtes de sécurité et `noindex` présents |
| Taille | 1,23 Go (toutes dépendances, y compris la CLI de migration) |
| Accès | **public** (dépôt public → paquet public, accès anonyme au manifeste confirmé). Il contient le code, aucun secret (la configuration se passe à l'exécution). Pour le rendre privé : réglages du paquet sur GitHub, puis `docker login ghcr.io` sur le serveur. |

Le PR n° 1 reste **en brouillon**.

## 2. Coût mensuel (une instance de préproduction, allumée 24 h/24)

| Poste | Configuration | Calcul | € HT/mois |
|-------|---------------|--------|-----------|
| Instance | BASIC2-A2C-4G (2 vCPU, 4 Go, 200 Mbps) | 0,023 €/h × 730 | **16,79** |
| Adresse IPv4 publique | 1 IP additionnelle | 0,005 €/h × 730 | **3,65** |
| Stockage de l'instance | Block Storage 5K, 30 Go | 0,000130 €/Go/h × 30 × 730 | **2,85** |
| Sauvegardes | Object Storage Paris One Zone, ≤ 10 Go, privé | 0,00803 €/Go/mois × 10 ; requêtes et entrée inclus ; sortie : 75 Go gratuits/mois | **≤ 0,08** |
| Adresse IPv6, trafic sortant | inclus dans le prix de l'instance | — | 0 |
| E-mails transactionnels | Resend, offre Free (3 000/mois, 100/jour, 1 webhook) | — | 0 |
| Image Docker | GHCR, dépôt public ; CI GitHub sur dépôt public | — | 0 |
| **Total** | | | **≈ 23,37 € HT** (≈ 28,04 € TTC avec TVA 20 %) |

Comment le ramener ou le borner :
- **Recette de 14 jours** (336 h) puis suppression de tout : ≈ **10,8 € HT** (instance 7,73 + IPv4 1,68 + stockage 1,31 + bucket 0,08).
- **Éteindre n'arrête pas tout** : instance éteinte, le volume et l'IPv4 restent facturés (≈ 6,5 €/mois). Pour ne plus rien payer : supprimer instance, volume, IP et bucket.
- Non inclus, non commandés : **nom de domaine** (un sous-domaine d'un domaine que vous possédez déjà coûte 0 € ; un domaine neuf : tarif du bureau d'enregistrement, **non vérifié**), hébergement DNS Scaleway (0,007 €/h par zone ≈ 5,11 €/mois : **à éviter**, utilisez le DNS de votre bureau d'enregistrement), snapshots (0,000049 €/Go/h), passage Resend en Pro (20 $/mois, nécessaire seulement au-delà de 100 e-mails/jour ou pour plus d'un webhook).
- Dépassements possibles : sauvegardes au-delà de 10 Go (+ 0,008 €/Go), sortie > 75 Go/mois (0,01 €/Go).

## 3. Configuration exacte à commander (à valider avant)

**Compte Scaleway** : un projet dédié `loopain-preprod` ; région **fr-par**, zone **fr-par-1**. Activer l'authentification à deux facteurs sur le compte.

**Instance**
- Type : `BASIC2-A2C-4G` · Image : **Ubuntu 24.04 LTS (Noble Numbat)** · Nom : `loopain-preprod`.
- Volume racine : **Block Storage 5K, 30 Go**.
- IP : **1 adresse IPv4 flexible** (réservée) + IPv6 (incluse).
- Clé SSH : **la vôtre uniquement** (aucun mot de passe).
- Groupe de sécurité (pare-feu), politique entrante par défaut : refuser. Autoriser : **TCP 80 et 443** depuis partout ; **TCP 22 uniquement depuis votre IP** ; sortant : tout autoriser.
- PostgreSQL n'est **jamais** exposé : il vit sur le réseau interne de Docker.

**Bucket de sauvegardes (privé)**
- Object Storage, fr-par, classe **One Zone**, nom unique (ex. `loopain-preprod-backups-<suffixe>`), **visibilité privée**.
- Une application IAM `loopain-preprod-backup` avec une clé d'API dédiée limitée au projet `loopain-preprod` (droits objets uniquement).

**Paquets sur le serveur** : `docker.io`, `docker-compose-v2`, `git`, `unattended-upgrades`.

**DNS (je ne touche à rien ; à faire par vous le moment venu)**
- `preprod.<votre-domaine>` : enregistrement **A** vers l'IPv4 de l'instance (et **AAAA** vers l'IPv6), TTL 300.
- Domaine d'envoi `mail.<votre-domaine>` : enregistrements **SPF**, **DKIM** fournis par Resend ; **DMARC** : `_dmarc.mail` = `v=DMARC1; p=none; rua=mailto:<adresse surveillée>`.

**Resend** : domaine `mail.<votre-domaine>` vérifié, région Europe (à confirmer dans la console) ; **suivi des ouvertures et des clics désactivé** ; webhook `https://preprod.<votre-domaine>/api/webhooks/resend` (événements : `email.bounced`, `email.complained`, `email.delivery_delayed`).

## 4. Fichier `deploy/.env` de la préproduction (valeurs exactes)

```bash
# --- Image et domaine ---
APP_IMAGE=ghcr.io/complabeta2025/loopain:e941e7e803af55c47597e5af7cac0375695221fb
APP_VERSION=e941e7e
APP_DOMAIN=preprod.<votre-domaine>
APP_URL=https://preprod.<votre-domaine>
ACME_EMAIL=<adresse technique surveillée>
APP_ENV=preproduction

# --- Base de données (le mot de passe est généré, jamais réutilisé ailleurs) ---
POSTGRES_USER=loopain
POSTGRES_DB=loopain
POSTGRES_PASSWORD=<openssl rand -base64 24 | tr -d '/+=\n'>

# --- Secrets de l'application ---
AUTH_SECRET=<openssl rand -base64 32>
AUTH_TRUST_HOST=true
CRON_SECRET=<openssl rand -hex 24>

# --- E-mails ---
RESEND_API_KEY=<clé Resend>
EMAIL_FROM="Loopain <no-reply@mail.<votre-domaine>>"
EMAIL_REPLY_TO=<boîte de contact surveillée>
RESEND_WEBHOOK_SECRET=<secret whsec_… du webhook>

# --- Sauvegardes chiffrées ---
BACKUP_AGE_RECIPIENT=<clé PUBLIQUE age1…>
BACKUP_S3_BUCKET=loopain-preprod-backups-<suffixe>
BACKUP_S3_ENDPOINT=https://s3.fr-par.scw.cloud
BACKUP_S3_REGION=fr-par
BACKUP_S3_ACCESS_KEY=<clé d'accès dédiée>
BACKUP_S3_SECRET_KEY=<clé secrète dédiée>
BACKUP_RETENTION_DAYS=14

# --- Supervision (facultatif mais recommandé) ---
HEALTHCHECK_CRON_URL=<URL heartbeat tâches>
HEALTHCHECK_BACKUP_URL=<URL heartbeat sauvegarde>

# --- Mentions légales : laisser vide en préproduction (brouillon visible, « À valider ») ou renseigner LEGAL_* ---
# FORECAST_ENABLED : ne pas définir (prévision désactivée)
```

Le fichier doit être en `chmod 600`. La préproduction a ses **propres** secrets, base et bucket : rien n'est partagé avec la future production.

## 5. Mise en route (une fois votre accord obtenu et les comptes créés)

```bash
cd ~/loopain/deploy   # dépôt cloné, .env créé
docker compose -f docker-compose.prod.yml pull
docker compose -f docker-compose.prod.yml up -d
curl -fsS https://preprod.<votre-domaine>/api/health
```

**Premier compte administrateur** (aucune donnée de démonstration en préproduction : le seed crée des comptes au mot de passe connu, **ne pas l'exécuter**). La commande ci-dessous a été testée contre le schéma réel (transaction annulée) ; l'administrateur acceptera les CGU à sa première connexion :

```bash
ADMIN_EMAIL='vous@exemple.fr'; ADMIN_NAME='Votre Nom'; read -rs -p 'Mot de passe (12 caractères min.) : ' ADMIN_PASSWORD; echo
HASH=$(docker compose -f docker-compose.prod.yml exec -T app node -e "process.stdout.write(require('bcryptjs').hashSync(process.argv[1],12))" "$ADMIN_PASSWORD")
docker compose -f docker-compose.prod.yml exec -T db psql -U loopain -d loopain -v ON_ERROR_STOP=1 \
  -v email="$ADMIN_EMAIL" -v name="$ADMIN_NAME" -v hash="$HASH" <<'SQL'
INSERT INTO "User" (id,email,"passwordHash",name,role,active,"createdAt","updatedAt")
VALUES (gen_random_uuid()::text, lower(:'email'), :'hash', :'name', 'ADMIN', true, now(), now());
SQL
```

Ensuite : renseigner dans l'administration le dépôt/les paramètres, créer le collecteur, inscrire une boulangerie de test, puis dérouler les scénarios de `docs/RECETTE.md` avec de **vraies** intégrations (e-mails réels, caméra sur un vrai téléphone), et **refaire l'exercice de restauration** (`HOSTING.md` §5) en notant le temps réel.

## 6. Ce qui n'est pas vérifié

- Le fichier `docker-compose.prod.yml` est **valide** (analyse `docker compose config` réussie) et l'image démarre contre une base vierge, mais **la pile complète (Caddy, planificateur, sauvegarde nocturne) n'a jamais tourné sur un serveur** : le premier démarrage réel peut révéler des ajustements (installation de `awscli`/`age` dans le conteneur de sauvegarde, délais de certificat).
- Les tarifs viennent des pages publiques à la date indiquée ; la facture réelle fait foi (IPv4, TVA, éventuels frais d'enregistrement du compte).
- Le temps réel de restauration sur Scaleway n'est pas mesuré.
