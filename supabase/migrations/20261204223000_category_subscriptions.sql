begin;

create table if not exists public.category_subscriptions (
  tid bigint not null,
  category_id integer not null references public.categories(id) on delete cascade,
  content_type text not null check (content_type in ('communities', 'bots')),
  created_at timestamptz not null default now(),
  primary key (tid, category_id, content_type)
);

create index if not exists category_subscriptions_category_type_idx
  on public.category_subscriptions (category_id, content_type);

alter table public.category_subscriptions enable row level security;
revoke all on table public.category_subscriptions from public, anon, authenticated;
grant select, insert, update, delete on table public.category_subscriptions to service_role;

create table if not exists public.category_notification_deliveries (
  community_id bigint not null references public.communities(id) on delete cascade,
  tid bigint not null,
  sent_at timestamptz not null default now(),
  primary key (community_id, tid)
);

alter table public.category_notification_deliveries enable row level security;
revoke all on table public.category_notification_deliveries from public, anon, authenticated;
grant select, insert on table public.category_notification_deliveries to service_role;

create or replace function public.tx_save_category_subscriptions(
  p_tid bigint,
  p_community_category_ids integer[] default '{}',
  p_bot_category_ids integer[] default '{}'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_community_ids integer[] := coalesce(p_community_category_ids, '{}'::integer[]);
  v_bot_ids integer[] := coalesce(p_bot_category_ids, '{}'::integer[]);
begin
  if p_tid is null or p_tid <= 0 then
    raise exception 'Некорректный пользователь';
  end if;
  if cardinality(v_community_ids) > 50 or cardinality(v_bot_ids) > 50 then
    raise exception 'Можно выбрать не более 50 категорий в каждом разделе';
  end if;

  if exists (
    select 1
    from unnest(v_community_ids) selected(id)
    left join public.categories c on c.id = selected.id and c.active
    where c.id is null or c.slug like 'bot-%'
  ) then
    raise exception 'Выбрана недействующая категория каналов и чатов';
  end if;

  if exists (
    select 1
    from unnest(v_bot_ids) selected(id)
    left join public.categories c on c.id = selected.id and c.active
    where c.id is null or c.slug not like 'bot-%'
  ) then
    raise exception 'Выбрана недействующая категория ботов';
  end if;

  delete from public.category_subscriptions where tid = p_tid;

  insert into public.category_subscriptions (tid, category_id, content_type)
  select p_tid, selected.id, 'communities'
  from (select distinct unnest(v_community_ids) as id) selected;

  insert into public.category_subscriptions (tid, category_id, content_type)
  select p_tid, selected.id, 'bots'
  from (select distinct unnest(v_bot_ids) as id) selected;

  return jsonb_build_object(
    'communities', to_jsonb(coalesce(v_community_ids, '{}'::integer[])),
    'bots', to_jsonb(coalesce(v_bot_ids, '{}'::integer[]))
  );
end;
$function$;

revoke all on function public.tx_save_category_subscriptions(bigint, integer[], integer[]) from public, anon, authenticated;
grant execute on function public.tx_save_category_subscriptions(bigint, integer[], integer[]) to service_role;

notify pgrst, 'reload schema';
commit;
