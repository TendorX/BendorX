grant select, insert, update, delete on table public.community_reports to service_role;
grant usage, select on sequence public.community_reports_id_seq to service_role;
notify pgrst, 'reload schema';
