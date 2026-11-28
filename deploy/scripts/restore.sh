#!/usr/bin/env bash
# Restaure une sauvegarde chiffrée dans une base ET un dossier de photos VIERGES.
# Usage : restore.sh <archive.tar.age> <fichier-clé-privée-age> <dossier-photos-cible>
# Variables : PGHOST/PGUSER/PGPASSWORD/PGDATABASE (base cible, vide ou inexistante côté données).
set -euo pipefail
ARCHIVE="${1:?archive}"; KEY="${2:?clé privée age}"; TARGET_UPLOADS="${3:?dossier photos}"
START=$(date +%s)
WORK="$(mktemp -d)"; trap 'rm -rf "$WORK"' EXIT
age -d -i "$KEY" "$ARCHIVE" | tar -C "$WORK" -xf -
( cd "$WORK" && sha256sum -c SHA256SUMS )
pg_restore --no-owner --no-privileges --clean --if-exists -d "$PGDATABASE" "$WORK/db.dump"
mkdir -p "$TARGET_UPLOADS"
tar -C "$TARGET_UPLOADS" -xf "$WORK/uploads.tar"
echo "[restore] terminé en $(( $(date +%s) - START )) s"
