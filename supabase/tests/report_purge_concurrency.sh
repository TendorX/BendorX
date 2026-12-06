#!/usr/bin/env bash
set -euo pipefail

DB_URL="${DB_URL:-}"
if [[ -z "$DB_URL" ]]; then
  DB_URL="$(supabase status --output env | sed -n 's/^DB_URL=//p' | head -n1 | tr -d '"')"
fi
if [[ -z "$DB_URL" ]]; then
  echo "Could not determine local Supabase DB_URL" >&2
  exit 1
fi

RESOLVE_ADMIN=900000000000029
REPORTER=900000000000030
PURGE_ADMIN=900000000000031
USERNAME=audit029_report_purge_concurrency
PURGE_PID=""
RESOLVE_PID=""

cleanup() {
  if [[ -n "$PURGE_PID" ]] && kill -0 "$PURGE_PID" 2>/dev/null; then
    kill "$PURGE_PID" 2>/dev/null || true
    wait "$PURGE_PID" 2>/dev/null || true
  fi
  if [[ -n "$RESOLVE_PID" ]] && kill -0 "$RESOLVE_PID" 2>/dev/null; then
    kill "$RESOLVE_PID" 2>/dev/null || true
    wait "$RESOLVE_PID" 2>/dev/null || true
  fi
  psql "$DB_URL" -v ON_ERROR_STOP=1 >/dev/null 2>&1 <<'SQL' || true
drop trigger if exists audit_029_delay_community_delete on public.communities;
drop function if exists public.audit_029_delay_community_delete();
delete from public.communities where username = 'audit029_report_purge_concurrency';
delete from public.audit_log
where actor_tid in (900000000000029, 900000000000030, 900000000000031);
delete from public.profiles
where tid in (900000000000029, 900000000000030, 900000000000031);
SQL
}
trap cleanup EXIT

psql "$DB_URL" -v ON_ERROR_STOP=1 <<'SQL'
drop trigger if exists audit_029_delay_community_delete on public.communities;
drop function if exists public.audit_029_delay_community_delete();
delete from public.communities where username = 'audit029_report_purge_concurrency';
delete from public.audit_log
where actor_tid in (900000000000029, 900000000000030, 900000000000031);
delete from public.profiles
where tid in (900000000000029, 900000000000030, 900000000000031);

insert into public.profiles (tid, name, role)
values
  (900000000000029, 'AUDIT-029 Resolve Staff', 'master_admin'),
  (900000000000030, 'AUDIT-029 Reporter', 'user'),
  (900000000000031, 'AUDIT-029 Purge Staff', 'master_admin');

insert into public.communities (owner_tid, username, link, title, status, deleted_at)
values (
  900000000000029,
  'audit029_report_purge_concurrency',
  'https://t.me/audit029_report_purge_concurrency',
  'AUDIT-029 concurrency regression',
  'deleted',
  now()
);

insert into public.community_reports (community_id, reporter_tid, category, description)
select id, 900000000000030, 'other', 'AUDIT-029 report/purge lock-order regression'
from public.communities
where username = 'audit029_report_purge_concurrency';

create or replace function public.audit_029_delay_community_delete()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.username = 'audit029_report_purge_concurrency' then
    perform pg_catalog.pg_sleep(5);
  end if;
  return old;
end;
$$;

create trigger audit_029_delay_community_delete
before delete on public.communities
for each row execute function public.audit_029_delay_community_delete();
SQL

COMMUNITY_ID="$(psql "$DB_URL" -Atq -c "select id from public.communities where username = '$USERNAME'")"
REPORT_ID="$(psql "$DB_URL" -Atq -c "select id from public.community_reports where community_id = $COMMUNITY_ID and reporter_tid = $REPORTER")"
test -n "$COMMUNITY_ID"
test -n "$REPORT_ID"

echo "Starting purge first; waiting until its BEFORE DELETE trigger is sleeping."
PGAPPNAME=audit029-purge PGOPTIONS='-c statement_timeout=15000ms' \
  psql "$DB_URL" -v ON_ERROR_STOP=1 -v VERBOSITY=verbose \
  -c "select public.tx_admin_purge_with_reason($PURGE_ADMIN, $COMMUNITY_ID, 'AUDIT-029 concurrency regression')" \
  >/tmp/audit029-purge.log 2>&1 &
PURGE_PID=$!

PURGE_READY=0
for _ in $(seq 1 100); do
  if ! kill -0 "$PURGE_PID" 2>/dev/null; then
    break
  fi
  SLEEPING="$(psql "$DB_URL" -Atq -c "select exists (
    select 1 from pg_stat_activity
    where application_name = 'audit029-purge'
      and state = 'active'
      and wait_event = 'PgSleep'
      and query like '%tx_admin_purge_with_reason%'
  )")"
  if [[ "$SLEEPING" == "t" ]]; then
    PURGE_READY=1
    break
  fi
  sleep 0.1
done

if [[ "$PURGE_READY" -ne 1 ]]; then
  echo "Purge did not reach the controlled delete pause." >&2
  cat /tmp/audit029-purge.log >&2 || true
  exit 1
fi

echo "Purge holds the community lock. Starting report resolution with a different staff actor."
PGAPPNAME=audit029-resolve PGOPTIONS='-c statement_timeout=15000ms' \
  psql "$DB_URL" -v ON_ERROR_STOP=1 -v VERBOSITY=verbose \
  -c "select public.tx_resolve_report($RESOLVE_ADMIN, $REPORT_ID, 'dismissed', 'AUDIT-029 concurrency regression', 'none', null)" \
  >/tmp/audit029-resolve.log 2>&1 &
RESOLVE_PID=$!

set +e
wait "$PURGE_PID"
PURGE_STATUS=$?
PURGE_PID=""
wait "$RESOLVE_PID"
RESOLVE_STATUS=$?
RESOLVE_PID=""
set -e

echo "purge exit status: $PURGE_STATUS"
echo "resolve exit status: $RESOLVE_STATUS"
echo "--- purge session ---"
cat /tmp/audit029-purge.log
echo "--- resolve session ---"
cat /tmp/audit029-resolve.log

if grep -Eiq 'deadlock detected|40P01' /tmp/audit029-purge.log /tmp/audit029-resolve.log; then
  echo "AUDIT-029 regression failed: PostgreSQL deadlock detected." >&2
  exit 1
fi
if [[ "$PURGE_STATUS" -ne 0 ]]; then
  echo "AUDIT-029 regression failed: permanent purge did not complete." >&2
  exit 1
fi
if [[ "$RESOLVE_STATUS" -eq 0 ]] || ! grep -q 'TX006' /tmp/audit029-resolve.log; then
  echo "AUDIT-029 regression failed: resolve must return TX006 after purge removes the community/report." >&2
  exit 1
fi

REMAINING="$(psql "$DB_URL" -Atq -c "select
  (select count(*) from public.communities where username = '$USERNAME') +
  (select count(*) from public.community_reports where id = $REPORT_ID)")"
if [[ "$REMAINING" != "0" ]]; then
  echo "AUDIT-029 regression failed: purge left community/report rows behind." >&2
  exit 1
fi

echo "AUDIT-029 regression passed: no 40P01; purge committed; concurrent resolve returned TX006."
