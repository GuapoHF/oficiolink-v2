#!/usr/bin/env bash
# Uso: PGHOST=/tmp PGPORT=54329 PGUSER=postgres bash database/tests/run_tests.sh
set -uo pipefail
cd "$(dirname "$0")/.."
DB=oficiolink_test
psql -v ON_ERROR_STOP=1 -q -d postgres -c "DROP DATABASE IF EXISTS $DB" -c "CREATE DATABASE $DB"
psql -v ON_ERROR_STOP=1 -q -d postgres -c "ALTER DATABASE $DB SET search_path = public, extensions"
for f in tests/00_supabase_stub.sql 01_schema.sql 02_rls_policies.sql 03_security_triggers.sql 04_seed_data.sql 05_production_hardening.sql 06_review_alerts.sql 07_location_and_schedule.sql; do
  echo "== aplicando $f"; psql -v ON_ERROR_STOP=1 -q -d $DB -f "$f" 2>&1 | grep -v "^$" | { grep -iv "NOTICE" || true; }
done
echo "== pruebas de seguridad"
rc=0
for t in tests/10_security_tests.sql tests/11_review_alerts_tests.sql; do
  psql -v ON_ERROR_STOP=1 -q -t -A -d $DB -f "$t" 2>&1 | sed -E 's/^psql:[^ ]+ (NOTICE|ERROR):  //' | grep -E '^(PASS|FAIL|ERROR|CONTEXT|QUERY|===)'
  [ "${PIPESTATUS[0]}" -eq 0 ] || rc=1
done
exit $rc
