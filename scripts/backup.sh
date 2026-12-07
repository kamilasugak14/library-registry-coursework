#!/bin/sh
# Щодобове резервне копіювання бази даних PostgreSQL.
# Копія створюється о BACKUP_HOUR:00 (за замовчуванням 03:00) утилітою pg_dump і стискається gzip;
# зберігаються останні BACKUP_KEEP копій (за замовчуванням 7), старіші видаляються.
# Відновлення:  gunzip -c backups/registry_<дата>.sql.gz | docker compose exec -T db psql -U registry library_registry
set -eu

KEEP="${BACKUP_KEEP:-7}"
HOUR="${BACKUP_HOUR:-03}"
DIR=/backups
mkdir -p "$DIR"

make_backup() {
  file="$DIR/registry_$(date +%Y-%m-%d_%H%M).sql.gz"
  if pg_dump --no-owner --clean --if-exists | gzip > "$file"; then
    echo "[backup] $(date '+%F %T') створено $file"
  else
    echo "[backup] $(date '+%F %T') ПОМИЛКА створення копії" >&2
    rm -f "$file"
    return
  fi
  # Ротація: лишаємо KEEP найновіших файлів
  ls -1t "$DIR"/registry_*.sql.gz 2>/dev/null | tail -n +"$((KEEP + 1))" | xargs -r rm -f
}

echo "[backup] планувальник запущено: щодня о ${HOUR}:00, зберігається ${KEEP} копій"
while true; do
  if [ "$(date +%H%M)" = "${HOUR}00" ]; then
    make_backup
    sleep 60
  fi
  sleep 30
done
