-- Bendor-X: remove non-API table privileges accidentally granted to public API roles.
-- Postgres 17 exposes MAINTAIN as a table privilege; keep the service_role grants intact.
begin;

revoke truncate, references, trigger, maintain
  on table public.community_reports
  from anon, authenticated;

alter default privileges for role postgres in schema public
  revoke truncate, references, trigger, maintain on tables
  from anon, authenticated;

commit;
