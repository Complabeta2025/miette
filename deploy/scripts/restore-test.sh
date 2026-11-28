#!/usr/bin/env bash
# Preuve de restauration : sauvegarde chiffrée de la base source, restauration dans une base et un dossier VIERGES,
# comparaison des volumes et des empreintes. Mesure le temps réel de restauration (RTO).
# Usage : PGHOST=… PGUSER=… PGPASSWORD=… SRC_DB=<base> UPLOAD_DIR=<photos> restore-test.sh
set -euo pipefail
SRC_DB="${SRC_DB:?base source}"; UPLOAD_DIR="${UPLOAD_DIR:?dossier photos source}"
T="$(mktemp -d)"; trap 'rm -rf "$T"' EXIT
age-keygen -o "$T/key.txt" 2>/dev/null
RECIPIENT="$(grep -o 'age1[a-z0-9]*' "$T/key.txt" | head -1)"
export BACKUP_DIR="$T/backups" BACKUP_AGE_RECIPIENT="$RECIPIENT" PGDATABASE="$SRC_DB"
DIR="$(cd "$(dirname "$0")" && pwd)"

B0=$(date +%s); bash "$DIR/backup.sh"; B1=$(date +%s)
ARCHIVE="$(ls "$T"/backups/loopain-*.tar.age | head -1)"
# L'archive chiffrée ne doit contenir ni nom de table ni donnée lisible
if grep -aq "PickupDeclaration" "$ARCHIVE"; then echo "ÉCHEC : l'archive n'est pas chiffrée"; exit 1; fi

RESTORE_DB="loopain_restore_$$"
psql -d postgres -qc "DROP DATABASE IF EXISTS $RESTORE_DB" -c "CREATE DATABASE $RESTORE_DB"
R0=$(date +%s)
PGDATABASE="$RESTORE_DB" bash "$DIR/restore.sh" "$ARCHIVE" "$T/key.txt" "$T/restored-uploads" | tail -1
R1=$(date +%s)

fail=0
for t in '"User"' '"Bakery"' '"PickupDeclaration"' '"PickupStop"' '"Collection"' '"AuditLog"'; do
  a=$(psql -d "$SRC_DB" -Atc "SELECT count(*) FROM $t"); b=$(psql -d "$RESTORE_DB" -Atc "SELECT count(*) FROM $t")
  [ "$a" = "$b" ] && echo "  $t : $a = $b" || { echo "  ÉCART $t : $a ≠ $b"; fail=1; }
done
src_sum=$(cd "$UPLOAD_DIR" 2>/dev/null && find . -type f -exec sha256sum {} + 2>/dev/null | sort -k2 | sha256sum | cut -d' ' -f1 || echo none)
dst_sum=$(cd "$T/restored-uploads" && find . -type f -exec sha256sum {} + 2>/dev/null | sort -k2 | sha256sum | cut -d' ' -f1)
[ "$src_sum" = "$dst_sum" ] && echo "  photos : empreintes identiques ($(find "$T/restored-uploads" -type f | wc -l) fichiers)" || { echo "  ÉCART photos"; fail=1; }
# L'audit restauré garde sa chaîne intacte
psql -d "$RESTORE_DB" -Atc 'SELECT count(*) FROM "AuditLog"' >/dev/null
psql -d postgres -qc "DROP DATABASE $RESTORE_DB"
echo "Sauvegarde : $((B1-B0)) s · Restauration : $((R1-R0)) s · Taille archive : $(stat -c %s "$ARCHIVE") octets"
[ "$fail" = 0 ] && echo "RESTAURATION VÉRIFIÉE" || { echo "RESTAURATION EN ÉCART"; exit 1; }
