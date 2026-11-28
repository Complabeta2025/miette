# Hébergement et exploitation du pilote Loopain

Ce document décrit l'hébergement **Scaleway (région Paris)** retenu pour le pilote, le coût, la sécurité, les
sauvegardes, la restauration, le déploiement, le retour arrière et la procédure de secours du jour de tournée.
Rien ici n'a été déployé : **aucune ressource payante n'a été créée et aucun DNS n'a été modifié.** Chaque action qui
demande votre accès ou votre accord est listée en fin de document.

## 1. Architecture

Un serveur unique (point de défaillance connu, accepté pour le pilote : voir §7).

```
Internet ──443──▶ Caddy (HTTPS auto) ──▶ app Next.js (conteneur, épinglé au commit)
                                          │                 │
                                          ▼                 ▼
                                   PostgreSQL 16     volume « uploads » (photos, privé)
                                   (réseau Docker interne, jamais exposé)
scheduler ──▶ /api/cron/rappels (toutes les 10 min : rappels, tournée du jour, reprise des e-mails)
backup    ──▶ chaque nuit ~03:15 UTC : pg_dump + photos → archive chiffrée (age) → Object Storage privé
```

- Instance : **BASIC2-A2C-4G** (2 vCPU, 4 Go), Ubuntu LTS, Paris (PAR-1).
- Fichiers : `deploy/docker-compose.prod.yml`, `deploy/Caddyfile`, `deploy/scripts/*`.
- Image : construite par la CI (`.github/workflows/image.yml`), étiquetée avec le **commit** :
  `ghcr.io/<organisation>/loopain:<sha>`. On déploie toujours un SHA précis, jamais `latest`.
- **Préproduction** : mêmes fichiers, **autre** instance (ou autre dossier), autre `.env`, autre base, autre bucket,
  `APP_ENV=preproduction` (aucune indexation, pages légales en brouillon visible), sous-domaine protégé.

## 2. Coût mensuel estimé (HT, consulté le 28/11/2026 sur les pages tarifaires publiques)

| Poste | Hypothèse | €/mois HT |
|-------|-----------|-----------|
| Instance BASIC2-A2C-4G (production) | 24 h/24 | **16,79** (tarif publié) |
| Block Storage 5K, 50 Go | 0,000130 €/Go/h | ≈ 4,75 |
| Object Storage (sauvegardes) | 20 Go, One Zone 0,00803 €/Go/mois (Multi-AZ : 0,01606) | ≈ 0,16 à 0,32 ; sortie : 75 Go gratuits/mois |
| Adresse IPv4 publique | non incluse dans l'instance | 3,65 (0,005 €/h, tarif publié) |
| Résend (e-mails) | Free : 3 000/mois, 100/jour, 1 webhook | 0 (Pro : 20 $/mois si besoin de plus) |
| Nom de domaine | 1 domaine + sous-domaine mail | ≈ 1 €/mois (estimation, **non vérifiée**) |
| **Production** (avec IPv4 : 0,005 €/h ≈ 3,65 €) | | **≈ 25,5 € HT** |
| Préproduction (une instance, voir `docs/PREPROD.md`) | instance 16,79 + IPv4 3,65 + 30 Go 2,85 + bucket ≤ 0,08 | **≈ 23,4 € HT** tant qu'elle est allumée |
| **Total production + préproduction allumées en permanence** | | **≈ 49 € HT** |

Postes variables : IPv4, snapshots (0,000049 €/Go/h), dépassement d'Object Storage, domaine, passage de Resend en Pro
(100 e-mails/jour maximum en Free ; 1 seul point d'entrée webhook en Free, donc pas de webhook de rebonds sur la
préproduction sans Pro). **Mesurez avant de passer à 8 Go** (BASIC2-A2C-8G : 25,18 €) : surveillez la mémoire
(`docker stats`) pendant la recette de charge ; ne montez que si la limite est démontrée.

## 3. Sécurité (checklist d'exploitation)

- [ ] Accès SSH par **clé uniquement**, mot de passe et connexion root désactivés ; utilisateur dédié.
- [ ] Pare-feu (groupe de sécurité Scaleway) : **ouvrir 80 et 443 seulement** (22 restreint à vos IP). PostgreSQL n'est jamais publié.
- [ ] Mises à jour de sécurité automatiques (`unattended-upgrades`) ; redémarrage planifié si noyau mis à jour.
- [ ] `.env` en `chmod 600`, jamais dans Git. Secrets distincts préproduction / production :
      `AUTH_SECRET` (`openssl rand -base64 32`), `CRON_SECRET`, `POSTGRES_PASSWORD`, `RESEND_API_KEY`, `RESEND_WEBHOOK_SECRET`.
- [ ] Caddy est le **seul point d'entrée** : il remplace tout `X-Forwarded-For` fourni par le client (la limitation
      de tentatives de connexion, d'inscription et de réinitialisation s'appuie sur l'IP qu'il transmet).
- [ ] Photos : volume privé, jamais servi directement ; lecture contrôlée par rôle et par boutique à chaque requête.
- [ ] Sauvegardes chiffrées avec **age** : la clé privée est gardée **hors du serveur** (coffre de mots de passe + copie papier).
- [ ] Bucket de sauvegarde **privé**, clés d'accès dédiées avec droits limités à ce bucket.
- [ ] Resend : **désactiver le suivi des ouvertures et des clics** dans les réglages du domaine (réglage par domaine,
      actif par défaut selon la tarification) ; SPF, DKIM et DMARC en place (voir §6).
- [ ] Supervision : voir §5.

## 4. Déploiement, retour arrière

Première installation (sur l'instance, en utilisateur dédié) :

```bash
sudo apt-get update && sudo apt-get install -y docker.io docker-compose-v2 git
git clone https://github.com/<organisation>/loopain.git && cd loopain/deploy
cp ../.env.example .env && chmod 600 .env   # puis renseigner TOUTES les valeurs (voir ci-dessous)
```

Variables propres au déploiement (en plus de `.env.example`) :
`APP_DOMAIN`, `ACME_EMAIL`, `APP_IMAGE`, `APP_VERSION`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`,
`APP_URL=https://<domaine canonique>`, `APP_ENV=production|preproduction`, `AUTH_SECRET`, `CRON_SECRET`,
`RESEND_API_KEY`, `EMAIL_FROM`, `EMAIL_REPLY_TO`, `RESEND_WEBHOOK_SECRET`,
`BACKUP_AGE_RECIPIENT` (clé **publique** age), `BACKUP_S3_BUCKET`, `BACKUP_S3_ACCESS_KEY`, `BACKUP_S3_SECRET_KEY`,
`BACKUP_S3_ENDPOINT=https://s3.fr-par.scw.cloud`, `HEALTHCHECK_CRON_URL`, `HEALTHCHECK_BACKUP_URL` (moniteurs « heartbeat »),
et toutes les `LEGAL_*` (voir `docs/LEGAL-A-VALIDER.md`).

Mise en ligne d'une version :

```bash
cd loopain/deploy
APP_IMAGE=ghcr.io/<organisation>/loopain:<sha> APP_VERSION=<sha> docker compose -f docker-compose.prod.yml pull
APP_IMAGE=ghcr.io/<organisation>/loopain:<sha> APP_VERSION=<sha> docker compose -f docker-compose.prod.yml up -d
curl -fsS https://<domaine>/api/health
```

Les migrations s'appliquent au démarrage (`prisma migrate deploy`). **Règle de compatibilité** : toute migration doit
rester compatible avec la version précédente de l'application (ajouter d'abord, supprimer plus tard, en deux livraisons).
Ainsi le **retour arrière** est simplement de relancer l'ancien SHA :

```bash
APP_IMAGE=ghcr.io/<organisation>/loopain:<ancien-sha> docker compose -f docker-compose.prod.yml up -d
```

Si une migration non compatible a été appliquée, restaurer d'abord la base (§5) : à éviter par la règle ci-dessus.

Vérifications après déploiement : domaine canonique en HTTPS ; variante (`www`) redirigée vers lui ; enregistrements DNS
(A, éventuel AAAA) ; e-mails (§6) ; `/api/health` = 200 ; page de connexion ; un enlèvement de test sur la préproduction.

## 5. Sauvegardes, restauration, supervision

- **Sauvegarde** : `deploy/scripts/backup.sh` (nuit, ~03:15 UTC) : `pg_dump -Fc` + archive des photos, empreintes SHA-256,
  chiffrement `age`, copie vers Object Storage, rétention 14 jours (`BACKUP_RETENTION_DAYS`). Un ping « heartbeat »
  (`HEALTHCHECK_BACKUP_URL`) signale chaque réussite : **l'absence de ping déclenche l'alerte**.
- **Restauration** : `deploy/scripts/restore.sh <archive.tar.age> <clé-privée> <dossier-photos>` vers une base **vierge**.
- **Preuve de restauration** : `deploy/scripts/restore-test.sh` (exécuté en CI) sauvegarde, détruit la base cible, restaure,
  compare les volumes des tables et les empreintes des photos. Mesure locale du 28/11/2026 (données de démonstration,
  PostgreSQL 16, sans réseau) : sauvegarde < 1 s, restauration < 1 s, archive 328 Ko, **tous les volumes identiques,
  18 photos aux empreintes identiques, journal d'audit de 508 lignes restauré**. Ce n'est **pas** une mesure sur Scaleway :
  **refaites le test sur l'instance de préproduction** (base + photos réelles, copie depuis l'Object Storage) et notez le temps.
- **Objectifs proposés pour le pilote** (à valider par le propriétaire) : **RPO ≤ 24 h** (sauvegarde quotidienne : on peut
  perdre au plus la journée), **RTO ≤ 4 h** (réinstaller l'instance, restaurer, rebrancher le DNS). La perte maximale
  réelle et le temps de reprise réel se mesurent lors de l'exercice sur la préproduction.
- **Supervision** (à brancher, aucun compte créé) : un moniteur externe sur `https://<domaine>/api/health` (alerte si ≠ 200),
  les deux « heartbeats » ci-dessus (tâches planifiées, sauvegarde), et l'alerte e-mail Scaleway sur l'espace disque.
  Journaux : `docker compose logs` (JSON structuré côté Caddy, sans données personnelles ; l'application n'écrit ni mot de
  passe, ni jeton, ni contenu d'e-mail dans ses journaux). Rotation : pilote Docker `json-file` (`max-size: 10m`, `max-file: 5`,
  à régler dans `/etc/docker/daemon.json`).

## 6. E-mails (Resend)

Domaine **vérifié** dédié à l'envoi (ex. `mail.<domaine>`) : publier les enregistrements **SPF** et **DKIM** fournis par
Resend, un **DMARC** progressif (`v=DMARC1; p=none; rua=mailto:<adresse surveillée>` puis `quarantine`), `EMAIL_FROM`
sur ce domaine, `EMAIL_REPLY_TO` = boîte de contact surveillée. Webhook : `https://<domaine>/api/webhooks/resend`
(événements : bounced, complained, delivery_delayed), secret dans `RESEND_WEBHOOK_SECRET`.
Tant que la clé et le domaine manquent : **livraison réelle bloquée** (le simulacre local écrit dans `.mail-outbox/`, réservé à
la recette locale). Les tests automatiques passent par le vrai adaptateur face à un faux serveur Resend.

## 7. Limites connues

- Serveur unique : si l'instance tombe, le service est indisponible jusqu'à la restauration (RTO ci-dessus).
- Procédure de secours le jour d'une tournée : **`/admin/secours`** imprime la liste minimale (ordre, adresses, créneaux,
  téléphones, charges, espèces prévues, colonnes « pesé » et « espèces remises »). Le collecteur note sur papier ; après la
  tournée l'administrateur ressaisit chaque arrêt avec « Saisir » (rapprochement des pesées et des espèces ; tracé à son
  nom). Imprimez ce plan **le matin** de chaque tournée tant que l'hébergement n'a pas fait ses preuves.
- Les distances de tournée sont des estimations (à vol d'oiseau × coefficient de détour, ou OSRM si configuré), pas un
  itinéraire routier confirmé.
- Aucune purge automatique des données anciennes : à décider avec les durées de conservation (`docs/LEGAL-A-VALIDER.md`).

## 8. Actions qui nécessitent votre accès ou votre validation

1. Créer le compte Scaleway, valider la dépense, créer l'instance, le Block Storage, le bucket **privé** et ses clés.
2. Acheter/pointer le **nom de domaine** (DNS : A/AAAA, alias → domaine canonique, SPF/DKIM/DMARC) : je ne modifie aucun DNS.
3. Créer le compte **Resend**, vérifier le domaine, désactiver le suivi, créer le webhook, fournir la clé.
4. Générer la paire de clés **age** (`age-keygen`) ; me donner **uniquement la clé publique** ; garder la privée hors serveur.
5. Fournir les informations légales (`docs/LEGAL-A-VALIDER.md`) et faire valider le protocole alimentaire.
6. Brancher les moniteurs (santé, heartbeats) et fournir les adresses d'alerte.
7. Renommage GitHub `miette` → `loopain` (action administrateur du dépôt) ; ensuite `git remote set-url origin …`.
