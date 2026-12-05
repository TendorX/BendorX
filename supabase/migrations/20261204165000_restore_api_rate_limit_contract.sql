begin;

create table if not exists public.api_rate_limits (
  action_key text not null,
  actor_tid bigint not null,
  window_started timestamptz not null default now(),
  hits integer not null default 0,
  constraint api_rate_limits_pkey primary key (action_key, actor_tid)
);

create index if not exists api_rate_limits_window_idx
  on public.api_rate_limits (window_started);

alter table public.api_rate_limits enable row level security;
revoke all on table public.api_rate_limits from public, anon, authenticated, service_role;

create or replace function public.tx_rate_limit_consume(
  p_action text,
  p_actor bigint,
  p_limit integer,
  p_window_seconds integer
)
returns void
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_hits integer;
begin
  if p_action is null
     or p_action = ''
     or p_actor is null
     or p_actor <= 0
     or p_limit <= 0
     or p_window_seconds <= 0
  then
    raise exception 'Invalid rate limit parameters';
  end if;

  if exists (
    select 1
    from public.profiles
    where tid = p_actor
      and role = 'master_admin'
      and coalesce(banned, false) = false
  ) then
    return;
  end if;

  insert into public.api_rate_limits (
    action_key, actor_tid, window_started, hits
  )
  values (p_action, p_actor, now(), 1)
  on conflict (action_key, actor_tid)
  do update set
    window_started = case
      when public.api_rate_limits.window_started
           + make_interval(secs => p_window_seconds) <= now()
      then now()
      else public.api_rate_limits.window_started
    end,
    hits = case
      when public.api_rate_limits.window_started
           + make_interval(secs => p_window_seconds) <= now()
      then 1
      else public.api_rate_limits.hits + 1
    end
  returning hits into v_hits;

  if v_hits > p_limit then
    raise exception using
      errcode = 'TX429',
      message = 'Слишком много действий. Попробуйте позже.';
  end if;
end;
$function$;

create or replace function public.tx_limit_vote()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
begin
  -- Повторная попытка той же пары не расходует лимит.
  if exists (
    select 1
    from public.votes
    where community_id = new.community_id
      and tid = new.tid
  ) then
    return new;
  end if;

  perform public.tx_rate_limit_consume(
    'vote',
    new.tid,
    30,
    3600
  );

  return new;
end;
$function$;

create or replace function public.tx_limit_favorite()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_tid bigint;
begin
  if tg_op = 'INSERT' then
    v_tid := new.tid;
  else
    v_tid := old.tid;
  end if;

  perform public.tx_rate_limit_consume(
    'favorite',
    v_tid,
    60,
    3600
  );

  if tg_op = 'DELETE' then
    return old;
  end if;

  return new;
end;
$function$;

drop trigger if exists trg_limit_vote on public.votes;
create trigger trg_limit_vote
  before insert on public.votes
  for each row execute function public.tx_limit_vote();

drop trigger if exists trg_limit_favorite on public.favorites;
create trigger trg_limit_favorite
  before insert or delete on public.favorites
  for each row execute function public.tx_limit_favorite();

revoke all on function public.tx_rate_limit_consume(text, bigint, integer, integer)
  from public, anon, authenticated;
grant execute on function public.tx_rate_limit_consume(text, bigint, integer, integer)
  to service_role;

revoke all on function public.tx_limit_vote()
  from public, anon, authenticated, service_role;
revoke all on function public.tx_limit_favorite()
  from public, anon, authenticated, service_role;

notify pgrst, 'reload schema';
commit;
