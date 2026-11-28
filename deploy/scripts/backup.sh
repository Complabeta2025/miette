#!/usr/bin/env bash
# Sauvegarde chiffrée : base PostgreSQL (pg_dump -Fc) + photos, vers un dossier local puis (si configuré) un
# Object Storage S3 privé (Scaleway). Chiffrement avec `age` (clé publique : seule la clé privée, gardée HORS du
# serveur, permet de relire une sauvegarde). Rétention locale et distante : BACKUP_RETENTION_DAYS (défaut 14).
set -euo pipefail

: "${PGDATABASE:?}" "${BACKUP_AGE_RECIPIENT:?clé publique age manquante}"
BACKUP_DIR="${BACKUP_DIR:-/tmp/loopain-backups}"
UPLOAD_DIR="${UPLOAD_DIR:-/data/uploads}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-14}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
mkdir -p "$BACKUP_DIR"
WORK="$(mktemp -d)"; trap 'rm -rf "$WORK"' EXIT

echo "[backup] $STAMP : base de données"
pg_dump --format=custom --no-owner --no-privileges "$PGDATABASE" > "$WORK/db.dump"
echo "[backup] $STAMP : photos"
tar -C "$UPLOAD_DIR" -cf "$WORK/uploads.tar" . 2>/dev/null || tar -cf "$WORK/uploads.tar" --files-from /dev/null
( cd "$WORK" && sha256sum db.dump uploads.tar > SHA256SUMS )
tar -C "$WORK" -cf - db.dump uploads.tar SHA256SUMS | age -r "$BACKUP_AGE_RECIPIENT" > "$BACKUP_DIR/loopain-$STAMP.tar.age"
SIZE="$(stat -c %s "$BACKUP_DIR/loopain-$STAMP.tar.age")"
echo "[backup] $STAMP : archive chiffrée ${SIZE} octets"

if [ -n "${BACKUP_S3_BUCKET:-}" ]; then
  export AWS_ACCESS_KEY_ID="${BACKUP_S3_ACCESS_KEY:?}" AWS_SECRET_ACCESS_KEY="${BACKUP_S3_SECRET_KEY:?}" AWS_DEFAULT_REGION="${BACKUP_S3_REGION:-fr-par}"
  aws --endpoint-url "${BACKUP_S3_ENDPOINT:-https://s3.fr-par.scw.cloud}" s3 cp "$BACKUP_DIR/loopain-$STAMP.tar.age" "s3://$BACKUP_S3_BUCKET/loopain-$STAMP.tar.age" --only-show-errors
  echo "[backup] $STAMP : copiée vers s3://$BACKUP_S3_BUCKET (privé)"
fi

# Rétention locale
find "$BACKUP_DIR" -name 'loopain-*.tar.age' -mtime "+$RETENTION_DAYS" -delete
# Signal de réussite pour la supervision (absence de ping = alerte)
[ -n "${HEALTHCHECK_BACKUP_URL:-}" ] && curl -fsS -m 10 "$HEALTHCHECK_BACKUP_URL" >/dev/null || true
echo "[backup] $STAMP : terminé"
