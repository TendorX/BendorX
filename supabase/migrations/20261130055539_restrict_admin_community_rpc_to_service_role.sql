revoke all on function public.tx_admin_delete_with_reason(bigint,bigint,text) from public, anon, authenticated;
revoke all on function public.tx_admin_freeze_with_reason(bigint,bigint,text) from public, anon, authenticated;
revoke all on function public.tx_admin_restore_with_reason(bigint,bigint,text) from public, anon, authenticated;
revoke all on function public.tx_admin_purge_with_reason(bigint,bigint,text) from public, anon, authenticated;
revoke all on function public.tx_admin_communities(bigint,boolean) from public, anon, authenticated;
revoke all on function public.tx_resolve_report(bigint,bigint,text,text,text,text) from public, anon, authenticated;

grant execute on function public.tx_admin_delete_with_reason(bigint,bigint,text) to service_role;
grant execute on function public.tx_admin_freeze_with_reason(bigint,bigint,text) to service_role;
grant execute on function public.tx_admin_restore_with_reason(bigint,bigint,text) to service_role;
grant execute on function public.tx_admin_purge_with_reason(bigint,bigint,text) to service_role;
grant execute on function public.tx_admin_communities(bigint,boolean) to service_role;
grant execute on function public.tx_resolve_report(bigint,bigint,text,text,text,text) to service_role;
