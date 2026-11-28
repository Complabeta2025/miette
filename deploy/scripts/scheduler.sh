#!/bin/sh
# Appelle les tâches planifiées de l'application toutes les 10 minutes (rappels, tournée du jour, reprise des e-mails).
# Un échec est signalé à la supervision (HEALTHCHECK_CRON_URL, ex. un moniteur « heartbeat ») par l'absence de ping.
while true; do
  if wget -qO- --header="Authorization: Bearer ${CRON_SECRET}" "${APP_INTERNAL_URL}/api/cron/rappels" >/dev/null 2>&1; then
    [ -n "${HEALTHCHECK_CRON_URL}" ] && wget -qO- "${HEALTHCHECK_CRON_URL}" >/dev/null 2>&1
  else
    echo "$(date -u +%FT%TZ) échec de la tâche planifiée /api/cron/rappels" >&2
  fi
  sleep 600
done
