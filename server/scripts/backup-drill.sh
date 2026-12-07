#!/usr/bin/env bash
# Ensaio de backup e restauração (M360 M03 × POV 26). Roda contra o compose (CI job `system`).
# 1) pg_dump (formato custom) do banco vivo; 2) restaura num banco novo; 3) compara contagens de todas as
# tabelas de verdade e confere que o trigger append-only da auditoria voltou. Qualquer divergência = falha.
set -euo pipefail
cd "$(dirname "$0")/.."
DC="docker compose"
PSQL="$DC exec -T postgres psql -U prismma -v ON_ERROR_STOP=1 -Atq"
COUNTS="SELECT string_agg(t || '=' || n, ' ' ORDER BY t) FROM (
  SELECT 'players' t, count(*) n FROM players UNION ALL SELECT 'sessions', count(*) FROM sessions
  UNION ALL SELECT 'characters', count(*) FROM characters UNION ALL SELECT 'character_inventory', count(*) FROM character_inventory
  UNION ALL SELECT 'character_skills', count(*) FROM character_skills UNION ALL SELECT 'hex_tiles', count(*) FROM hex_tiles
  UNION ALL SELECT 'action_jobs', count(*) FROM action_jobs UNION ALL SELECT 'event_outbox', count(*) FROM event_outbox
  UNION ALL SELECT 'admin_audit', count(*) FROM admin_audit UNION ALL SELECT 'schema_migrations', count(*) FROM schema_migrations) x"
TRIGGER="SELECT count(*) FROM pg_trigger WHERE tgname = 'admin_audit_no_update_delete'"

# Servidor parado: nenhuma escrita entre o dump e a contagem (senão a comparação mediria uma corrida, não o backup).
$DC stop server
started=$(date +%s)
$DC exec -T postgres pg_dump -U prismma -d prismma -Fc > /tmp/prismma.dump
before=$($PSQL -d prismma -c "$COUNTS")
$PSQL -d postgres -c "DROP DATABASE IF EXISTS restore_drill" -c "CREATE DATABASE restore_drill"
$DC exec -T postgres pg_restore -U prismma -d restore_drill --exit-on-error < /tmp/prismma.dump
after=$($PSQL -d restore_drill -c "$COUNTS")
trigger=$($PSQL -d restore_drill -c "$TRIGGER")
elapsed=$(( $(date +%s) - started ))

echo "antes:    $before"
echo "depois:   $after"
echo "trigger append-only restaurado: $trigger · dump: $(du -h /tmp/prismma.dump | cut -f1) · tempo total: ${elapsed}s"
[ "$before" = "$after" ] || { echo "RESTAURAÇÃO DIVERGENTE"; exit 1; }
[ "$trigger" = "1" ] || { echo "TRIGGER DA AUDITORIA AUSENTE APÓS RESTAURAR"; exit 1; }
echo "BACKUP/RESTAURAÇÃO OK"
