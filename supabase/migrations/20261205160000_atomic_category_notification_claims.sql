begin;

alter table public.category_notification_deliveries
  add column if not exists delivery_state text not null default 'sent'
    check (delivery_state in ('pending', 'sent')),
  add column if not exists claimed_at timestamptz not null default now(),
  add column if not exists claim_token uuid;

-- A pending claim is not a delivered notification. Preserve historical sent_at
-- values while allowing new pending rows to keep sent_at NULL.
alter table public.category_notification_deliveries
  alter column sent_at drop not null,
  alter column sent_at drop default;

-- Claim recipients atomically. A concurrent invocation cannot claim a fresh
-- pending row; abandoned claims become retryable after 15 minutes.
create or replace function public.tx_claim_category_notification_deliveries(
  p_community_id bigint,
  p_tids bigint[]
)
returns table(tid bigint, claim_token uuid)
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if p_community_id is null or p_community_id <= 0
     or p_tids is null or cardinality(p_tids) > 20
     or exists (
       select 1
       from unnest(coalesce(p_tids, '{}'::bigint[])) as selected(recipient_tid)
       where recipient_tid is null or recipient_tid <= 0
     )
  then
    raise exception 'Некорректные параметры резервирования уведомлений';
  end if;

  return query
  insert into public.category_notification_deliveries as current_delivery (
    community_id, tid, sent_at, delivery_state, claimed_at, claim_token
  )
  select p_community_id, selected.recipient_tid, null, 'pending', now(), gen_random_uuid()
  from (
    select distinct unnest(p_tids) as recipient_tid
  ) selected
  on conflict on constraint category_notification_deliveries_pkey do update
    set sent_at = null,
        delivery_state = 'pending',
        claimed_at = now(),
        claim_token = gen_random_uuid()
    where current_delivery.delivery_state = 'pending'
      and current_delivery.claimed_at < now() - interval '15 minutes'
  returning current_delivery.tid, current_delivery.claim_token;
end;
$function$;

revoke all on function public.tx_claim_category_notification_deliveries(bigint, bigint[])
  from public, anon, authenticated;
grant execute on function public.tx_claim_category_notification_deliveries(bigint, bigint[])
  to service_role;
grant select, insert, update, delete on table public.category_notification_deliveries
  to service_role;

notify pgrst, 'reload schema';
commit;
