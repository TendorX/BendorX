-- Create a community and persist all database-backed submission fields atomically.
-- Telegram API checks and Storage object existence checks remain in the Edge Function.
begin;

create or replace function public.tx_submit_multi_complete(
  p_tid bigint,
  p_username text,
  p_title text,
  p_desc text,
  p_cats integer[],
  p_tags text[],
  p_kind text,
  p_private_link text,
  p_website_url text,
  p_avatar_path text,
  p_card_theme text,
  p_card_frame text,
  p_card_emoji text,
  p_owner_verified boolean,
  p_verified_chat_id bigint
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_profile public.profiles%rowtype;
  v_username text;
  v_community_id bigint;
  v_categories integer[];
  v_status text;
  v_kind text;
  v_link text;
  v_website_url text;
  v_avatar_path text;
  v_card_theme text;
  v_card_frame text;
  v_card_emoji text;
  v_owner_verified boolean := coalesce(p_owner_verified, false);
begin
  -- Serialize eligibility with concurrent bans and staff-role changes.
  select * into v_profile
  from public.profiles
  where tid = p_tid
  for update;

  if not found or coalesce(v_profile.banned, true) then
    raise exception 'Аккаунт ограничен' using errcode = 'TX001';
  end if;

  v_status := case
    when v_profile.role in ('master_admin', 'admin') then 'approved'
    else 'pending'
  end;

  v_username := lower(regexp_replace(coalesce(p_username, ''), '^@', ''));
  if v_username !~ '^[a-z0-9_]{4,32}$' then
    raise exception 'Ссылка неверная' using errcode = 'TX002';
  end if;

  -- Archived communities continue to reserve their usernames.
  if exists (
    select 1 from public.communities
    where lower(username) = v_username
  ) then
    raise exception 'Сообщество уже добавлено или находится в архиве. Обратитесь к администратору.'
      using errcode = 'TX003';
  end if;

  if char_length(coalesce(p_title, '')) < 2 or char_length(p_title) > 80 then
    raise exception 'Название: 2–80 символов' using errcode = 'TX004';
  end if;

  if coalesce(cardinality(p_cats), 0) < 1 or cardinality(p_cats) > 3 then
    raise exception 'Выберите от 1 до 3 категорий' using errcode = 'TX005';
  end if;

  if exists (
    select 1
    from unnest(p_cats) selected(id)
    left join public.categories c on c.id = selected.id and c.active
    where c.id is null
  ) then
    raise exception 'Выбрана недействующая категория' using errcode = 'TX005';
  end if;

  select array_agg(distinct selected.id order by selected.id)
  into v_categories
  from unnest(p_cats) selected(id);

  if coalesce(cardinality(v_categories), 0) < 1 or cardinality(v_categories) > 3 then
    raise exception 'Выберите от 1 до 3 категорий' using errcode = 'TX005';
  end if;

  v_kind := case when p_kind in ('group', 'supergroup', 'channel') then p_kind else 'group' end;

  if nullif(btrim(p_private_link), '') is not null
     and btrim(p_private_link) !~ '^https?://(www\.)?(t\.me|telegram\.me)/(\+[A-Za-z0-9_-]+|joinchat/[A-Za-z0-9_-]+)/?$' then
    raise exception 'Некорректная пригласительная ссылка Telegram' using errcode = 'TX004';
  end if;
  v_link := coalesce(nullif(btrim(p_private_link), ''), 'https://t.me/' || v_username);

  v_website_url := nullif(btrim(p_website_url), '');
  if v_website_url is not null
     and (char_length(v_website_url) > 500 or v_website_url !~ '^https://[^[:space:]]+$') then
    raise exception 'Укажите корректную ссылку на сайт (HTTPS)' using errcode = 'TX004';
  end if;

  v_avatar_path := nullif(btrim(p_avatar_path), '');
  if v_avatar_path is not null
     and v_avatar_path !~ ('^a/' || p_tid::text || '/[0-9a-f-]{36}[.]jpg$') then
    raise exception 'Некорректное изображение' using errcode = 'TX004';
  end if;

  v_card_theme := coalesce(nullif(p_card_theme, ''), 'violet');
  if v_card_theme not in (
    'default','violet','ocean','sunset','emerald','ruby','gold','blue','midnight',
    'crimson','coral','pink','lavender','ice','turquoise','lime','forest','amber',
    'copper','graphite','plum','mint','sand','aurora','galaxy','tropical'
  ) then
    raise exception 'Некорректная тема карточки' using errcode = 'TX004';
  end if;

  v_card_frame := coalesce(nullif(p_card_frame, ''), 'none');
  if v_card_frame not in ('none','claws','thorns','chain','royal') then
    raise exception 'Некорректная рамка карточки' using errcode = 'TX004';
  end if;

  v_card_emoji := coalesce(nullif(p_card_emoji, ''), '✨');
  if v_card_emoji not in ('✨','🔥','⚡','🚀','💎','🎮','👑','🌸','⭐','🦋','🐼','🎯','💫','🌙','🍀','🎧','🧩','❤️','☀️','🪐') then
    raise exception 'Некорректный значок карточки' using errcode = 'TX004';
  end if;

  begin
    insert into public.communities(
      owner_tid, username, link, title, description, kind,
      category_id, category_ids, tags, status, approved_at,
      website_url, avatar_path, card_theme, card_frame, card_emoji, owner_verified
    )
    values (
      p_tid, v_username, v_link, btrim(p_title),
      left(coalesce(p_desc, ''), 500), v_kind,
      v_categories[1], v_categories, coalesce(p_tags, '{}'),
      v_status, case when v_status = 'approved' then now() else null end,
      v_website_url, v_avatar_path, v_card_theme, v_card_frame, v_card_emoji,
      v_owner_verified
    )
    returning id into v_community_id;
  exception when unique_violation then
    raise exception 'Сообщество уже добавлено или находится в архиве. Обратитесь к администратору.'
      using errcode = 'TX003';
  end;

  insert into public.audit_log(actor_tid, action, target, details)
  values (
    p_tid,
    case when v_status = 'approved' then 'admin_submit_approved' else 'submit' end,
    'community:' || v_community_id,
    jsonb_build_object('status', v_status)
  );

  if v_owner_verified then
    insert into public.audit_log(actor_tid, action, target, details)
    values (
      p_tid,
      'community_owner_verified',
      'community:' || v_community_id,
      jsonb_build_object('source', 'telegram_bot', 'chat_id', p_verified_chat_id)
    );
  end if;

  return jsonb_build_object(
    'id', v_community_id,
    'status', v_status,
    'owner_verified', v_owner_verified
  );
end;
$function$;

-- Keep the legacy seven-argument RPC contract for any older caller.
create or replace function public.tx_submit_multi(
  p_tid bigint,
  p_username text,
  p_title text,
  p_desc text,
  p_cats integer[],
  p_tags text[],
  p_kind text
)
returns bigint
language sql
security definer
set search_path = ''
as $function$
  select (public.tx_submit_multi_complete(
    p_tid, p_username, p_title, p_desc, p_cats, p_tags, p_kind,
    null, null, null, 'default', 'none', '✨', false, null
  )->>'id')::bigint;
$function$;

alter table public.communities
  drop constraint if exists communities_card_theme_check;
alter table public.communities
  add constraint communities_card_theme_check
  check (card_theme = any (array[
    'default','violet','ocean','sunset','emerald','ruby','gold','blue','midnight',
    'crimson','coral','pink','lavender','ice','turquoise','lime','forest','amber',
    'copper','graphite','plum','mint','sand','aurora','galaxy','tropical'
  ]::text[]));

revoke all on function public.tx_submit_multi_complete(bigint,text,text,text,integer[],text[],text,text,text,text,text,text,text,boolean,bigint)
  from public, anon, authenticated;
grant execute on function public.tx_submit_multi_complete(bigint,text,text,text,integer[],text[],text,text,text,text,text,text,text,boolean,bigint)
  to service_role;

revoke all on function public.tx_submit_multi(bigint,text,text,text,integer[],text[],text)
  from public, anon, authenticated;
grant execute on function public.tx_submit_multi(bigint,text,text,text,integer[],text[],text)
  to service_role;

notify pgrst, 'reload schema';
commit;
