#!/usr/bin/env bash
# ==============================================================================
# Turno Agenda — Respaldo Atómico SQLite WAL + Replicación Externa (Off-Site)
# ==============================================================================
# Cron diario: 30 3 * * * /usr/local/bin/backup-turno-agenda.sh >> /var/log/turno-agenda-backup.log 2>&1
# Para activar subida automática diaria a la nube (Google Drive / Cloudflare R2 / S3):
#   1. Configura un remote con `rclone config` (por ejemplo llamado "gdrive" o "r2")
#   2. Exporta OFFSITE_REMOTE="gdrive:Turno-Backups" en /etc/default/turno-backup
# ==============================================================================
set -euo pipefail

APP_DIR="/root/turno-agenda"
DATA_DIR="${APP_DIR}/data"
DB_FILE="${DATA_DIR}/turno.db"
BACKUP_DIR="/root/backups/turno-agenda"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
STAMP="$(date +%Y%m%d-%H%M%S)"
STAGE_DIR="$(mktemp -d /tmp/turno-backup-XXXXXX)"
ARCHIVE="${BACKUP_DIR}/turno-agenda-${STAMP}.tar.gz"

# Cargar configuración off-site opcional si existe
if [[ -f /etc/default/turno-backup ]]; then
  # shellcheck disable=SC1091
  source /etc/default/turno-backup
fi

cleanup() {
  rm -rf "$STAGE_DIR"
}
trap cleanup EXIT

mkdir -p "$BACKUP_DIR"

# 1. Snapshot atómico y consistente de SQLite en modo WAL
if [[ -f "$DB_FILE" ]]; then
  if command -v sqlite3 >/dev/null 2>&1; then
    sqlite3 "$DB_FILE" ".backup '${STAGE_DIR}/turno.db'"
    INTEGRITY="$(sqlite3 "${STAGE_DIR}/turno.db" 'PRAGMA integrity_check;' 2>&1 || true)"
    if [[ "$INTEGRITY" != "ok" ]]; then
      echo "[$(date -Iseconds)] ERROR: PRAGMA integrity_check falló: ${INTEGRITY}" >&2
      exit 2
    fi
  else
    cp -a "$DB_FILE" "${STAGE_DIR}/turno.db"
    [[ -f "${DB_FILE}-wal" ]] && cp -a "${DB_FILE}-wal" "${STAGE_DIR}/turno.db-wal"
    [[ -f "${DB_FILE}-shm" ]] && cp -a "${DB_FILE}-shm" "${STAGE_DIR}/turno.db-shm"
  fi
fi

# 2. Copiar estados JSON, uploads y .env
for f in server-state.json chat-store.json tenant-store.json; do
  [[ -f "${DATA_DIR}/${f}" ]] && cp -a "${DATA_DIR}/${f}" "${STAGE_DIR}/${f}"
done
[[ -d "${DATA_DIR}/uploads" ]] && cp -a "${DATA_DIR}/uploads" "${STAGE_DIR}/uploads"
[[ -f "${APP_DIR}/.env" ]] && cp -a "${APP_DIR}/.env" "${STAGE_DIR}/.env"

# 3. Empaquetar archivo comprimido con permisos restringidos
tar -czf "$ARCHIVE" -C "$STAGE_DIR" .
chmod 600 "$ARCHIVE"
SIZE_BYTES="$(stat -c%s "$ARCHIVE")"
echo "[$(date -Iseconds)] Backup WAL local OK: $(basename "$ARCHIVE") (${SIZE_BYTES} bytes)"

# 4. Replicación externa automática vía rclone (si OFFSITE_REMOTE está configurado)
if [[ -n "${OFFSITE_REMOTE:-}" ]] && command -v rclone >/dev/null 2>&1; then
  if rclone copy "$ARCHIVE" "${OFFSITE_REMOTE}" --transfers=1 --retries=3; then
    echo "[$(date -Iseconds)] Off-site OK -> ${OFFSITE_REMOTE}/$(basename "$ARCHIVE")"
    rclone delete "${OFFSITE_REMOTE}" --min-age 30d 2>/dev/null || true
  else
    echo "[$(date -Iseconds)] WARN: falló subida off-site a ${OFFSITE_REMOTE}" >&2
  fi
else
  echo "[$(date -Iseconds)] INFO: OFFSITE_REMOTE no configurado en /etc/default/turno-backup (solo copia local)."
fi

# 5. Rotación local (mantener últimos RETENTION_DAYS días)
find "$BACKUP_DIR" -name "turno-agenda-*.tar.gz" -type f -mtime "+${RETENTION_DAYS}" -delete
