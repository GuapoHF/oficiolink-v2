#!/usr/bin/env bash
# Uso: PGHOST=/tmp PGPORT=54329 PGUSER=postgres bash database/tests/run_tests.sh
set -uo pipefail
cd "$(dirname "$0")/.."
DB=oficiolink_test
psql -v ON_ERROR_STOP=1 -q -d postgres -c "DROP DATABASE IF EXISTS $DB" -c "CREATE DATABASE $DB"
psql -v ON_ERROR_STOP=1 -q -d postgres -c "ALTER DATABASE $DB SET search_path = public, extensions"
for f in tests/00_supabase_stub.sql 01_schema.sql 02_rls_policies.sql 03_security_triggers.sql 04_seed_data.sql 05_production_hardening.sql 06_review_alerts.sql 07_location_and_schedule.sql 08_account_deletion_support.sql 09_storage_hardening.sql; do
  echo "== aplicando $f"; psql -v ON_ERROR_STOP=1 -q -d $DB -f "$f" 2>&1 | grep -v "^$" | { grep -iv "NOTICE" || true; }
done
echo "== pruebas de seguridad"
rc=0
for t in tests/10_security_tests.sql tests/11_review_alerts_tests.sql; do
  psql -v ON_ERROR_STOP=1 -q -t -A -d $DB -f "$t" 2>&1 | sed -E 's/^psql:[^ ]+ (NOTICE|ERROR):  //' | grep -E '^(PASS|FAIL|ERROR|CONTEXT|QUERY|===)'
  [ "${PIPESTATUS[0]}" -eq 0 ] || rc=1
done

echo "== reinicio de datos (maintenance/reset_demo_data.sql)"
# Salvaguarda: sin administradores el script debe abortar y no borrar nada
psql -q -d $DB -c "UPDATE public.users_profiles SET role = 'client' WHERE role = 'admin'" >/dev/null
if psql -v ON_ERROR_STOP=1 -q -d $DB -f maintenance/reset_demo_data.sql >/dev/null 2>&1; then echo "FAIL  el reinicio debía abortar sin administradores"; rc=1; else echo "PASS  el reinicio aborta si no hay administradores"; fi
if [ "$(psql -tA -d $DB -c 'SELECT count(*) FROM auth.users')" -lt 3 ]; then echo "FAIL  el reinicio abortado borró datos"; rc=1; else echo "PASS  el reinicio abortado no borró nada"; fi
psql -q -d $DB -c "UPDATE public.users_profiles SET role = 'admin' WHERE id = '55555555-5555-5555-5555-555555555555'" >/dev/null
psql -v ON_ERROR_STOP=1 -q -t -A -d $DB -f maintenance/reset_demo_data.sql >/dev/null || { echo "FAIL  el reinicio falló"; rc=1; }
psql -v ON_ERROR_STOP=1 -q -t -A -d $DB -f tests/12_reset_tests.sql 2>&1 | sed -E 's/^psql:[^ ]+ (NOTICE|ERROR):  //' | grep -E '^(PASS|FAIL|ERROR|CONTEXT|QUERY|===)'
[ "${PIPESTATUS[0]}" -eq 0 ] || rc=1
echo "== datos de demostración (maintenance/seed_demo_data.sql)"
# Sin la llave de cifrado debe fallar con claridad y no cargar nada
psql -q -d $DB -c "DELETE FROM vault.secrets WHERE name = 'pii_master_key'" >/dev/null
if psql -v ON_ERROR_STOP=1 -q -d $DB -f maintenance/seed_demo_data.sql >/dev/null 2>&1; then echo "FAIL  la carga debía fallar sin la llave de cifrado"; rc=1; else echo "PASS  la carga falla sin la llave de cifrado"; fi
[ "$(psql -tA -d $DB -c 'SELECT count(*) FROM auth.users')" = "1" ] || { echo "FAIL  la carga fallida dejó datos"; rc=1; }
psql -q -d $DB -c "INSERT INTO vault.secrets (name, secret) VALUES ('pii_master_key', 'b4e2a8c01d7f4e9a8b3c6d5e0f1a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c')" >/dev/null
psql -v ON_ERROR_STOP=1 -q -t -A -d $DB -f maintenance/seed_demo_data.sql >/dev/null || { echo "FAIL  la carga de datos de demostración falló"; rc=1; }
COUNTS1=$(psql -tA -d $DB -c "SELECT (SELECT count(*) FROM auth.users)||'/'||(SELECT count(*) FROM public.service_requests)||'/'||(SELECT count(*) FROM public.verified_reviews)||'/'||(SELECT count(*) FROM public.portfolio_projects)||'/'||(SELECT count(*) FROM auth.identities)")
psql -v ON_ERROR_STOP=1 -q -t -A -d $DB -f maintenance/seed_demo_data.sql >/dev/null || { echo "FAIL  la segunda carga falló"; rc=1; }
COUNTS2=$(psql -tA -d $DB -c "SELECT (SELECT count(*) FROM auth.users)||'/'||(SELECT count(*) FROM public.service_requests)||'/'||(SELECT count(*) FROM public.verified_reviews)||'/'||(SELECT count(*) FROM public.portfolio_projects)||'/'||(SELECT count(*) FROM auth.identities)")
if [ "$COUNTS1" = "$COUNTS2" ]; then echo "PASS  la carga es repetible (sin duplicados): $COUNTS1"; else echo "FAIL  la carga duplicó datos: $COUNTS1 -> $COUNTS2"; rc=1; fi
psql -v ON_ERROR_STOP=1 -q -t -A -d $DB -f maintenance/seed_demo_avatars_illustrated.sql >/dev/null || { echo "FAIL  los avatares ilustrados fallaron"; rc=1; }
psql -q -t -A -d $DB -c "SELECT count(*) FROM public.users_profiles WHERE avatar_url LIKE 'https://api.dicebear.com/%'" | grep -qx 13 && echo 'PASS  13 avatares ilustrados asignados' || { echo 'FAIL  los avatares ilustrados no se asignaron'; rc=1; }
psql -v ON_ERROR_STOP=1 -q -t -A -d $DB -f maintenance/seed_demo_avatars.sql >/dev/null || { echo "FAIL  la asignación de fotos falló"; rc=1; }
psql -v ON_ERROR_STOP=1 -q -t -A -d $DB -f tests/13_seed_tests.sql 2>&1 | sed -E 's/^psql:[^ ]+ (NOTICE|ERROR):  //' | grep -E '^(PASS|FAIL|ERROR|CONTEXT|QUERY|===)'
[ "${PIPESTATUS[0]}" -eq 0 ] || rc=1
exit $rc
