#!/usr/bin/env bash
# Lance backup.sh chaque jour à ~03:15 (heure du serveur, UTC). Installe aws-cli et age au premier démarrage.
set -uo pipefail
apt-get update -qq && apt-get install -y -qq age awscli curl >/dev/null 2>&1 || echo "[backup] installation des outils impossible" >&2
while true; do
  now=$(date -u +%s); next=$(date -u -d "tomorrow 03:15" +%s); [ "$(date -u +%H%M)" -lt 0315 ] && next=$(date -u -d "today 03:15" +%s)
  sleep $(( next - now ))
  bash /deploy/backup.sh || echo "[backup] ÉCHEC $(date -u +%FT%TZ)" >&2
done
