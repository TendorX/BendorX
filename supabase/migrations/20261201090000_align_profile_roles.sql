-- Bendor-X: align profile roles with the four roles used by the application.
-- Safe guard: stop rather than silently changing any existing profile role.
begin;

do $$
begin
  if exists (
    select 1
    from public.profiles
    where role not in ('user', 'moderator', 'admin', 'master_admin')
  ) then
    raise exception 'Cannot tighten profiles_role_check: profiles contain a legacy role. Review those profiles first.';
  end if;
end;
$$;

alter table public.profiles
  drop constraint if exists profiles_role_check;

alter table public.profiles
  add constraint profiles_role_check
  check (role in ('user', 'moderator', 'admin', 'master_admin'));

create or replace function public.tx_is_staff(p_tid bigint)
returns boolean
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
  select coalesce(
    (
      select role in ('master_admin', 'admin', 'moderator')
             and not banned
      from public.profiles
      where tid = p_tid
    ),
    false
  )
$function$;

notify pgrst, 'reload schema';
commit;
