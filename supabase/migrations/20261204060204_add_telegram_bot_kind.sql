
begin;

alter table public.communities
  drop constraint if exists communities_kind_check;
alter table public.communities
  add constraint communities_kind_check
  check (kind = any (array['group'::text, 'supergroup'::text, 'channel'::text, 'bot'::text]));

create or replace function public.tx_submit_multi_complete(
  p_tid bigint, p_username text, p_title text, p_desc text,
  p_cats integer[], p_tags text[], p_kind text,
  p_private_link text, p_website_url text, p_avatar_path text,
  p_card_theme text, p_card_frame text, p_card_emoji text,
  p_owner_verified boolean, p_verified_chat_id bigint
)
returns jsonb
language plpgsql
security definer
set search_path to ''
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

  v_kind := case when p_kind in ('group', 'supergroup', 'channel', 'bot') then p_kind else 'group' end;

  if nullif(btrim(p_private_link), '') is not null
     and btrim(p_private_link) !~ '^https?://(www\\.)?(t\\.me|telegram\\.me)/(\\+[A-Za-z0-9_-]+|joinchat/[A-Za-z0-9_-]+)/?$' then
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

create or replace function public.tx_queue(p_actor bigint)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
begin
  if not tx_is_staff(p_actor) then
    raise exception 'Недостаточно прав' using errcode = 'TX403';
  end if;

  return coalesce((
    select jsonb_agg(
      jsonb_build_object(
        'id', m.id,
        'title', m.title,
        'username', m.username,
        'description', m.description,
        'kind', m.kind,
        'category', (
          select string_agg(c.title, ', ' order by c.sort, c.id)
          from categories c
          where c.id = any(
            coalesce(nullif(m.category_ids, '{}'::integer[]), array[m.category_id])
          )
        ),
        'owner', p.name,
        'at', m.created_at
      )
      order by m.id
    )
    from communities m
    left join profiles p on p.tid = m.owner_tid
    where m.status = 'pending'
  ), '[]'::jsonb);
end
$function$;

drop function if exists public.tx_catalog(text, integer, text, integer);

create function public.tx_catalog(
  p_q text default null,
  p_cat integer default null,
  p_sort text default 'top',
  p_limit integer default 100
)
returns table(
  id bigint, title text, username text, description text,
  category_id integer, category text, tags text[],
  votes bigint, rank bigint, growth bigint, created_at timestamptz,
  card_theme text, card_emoji text, card_frame text, kind text
)
language sql
stable
security definer
set search_path to ''
as $function$
  with q as (
    select
      '%' ||
      replace(
        replace(
          replace(trim(coalesce(p_q, '')), chr(92), chr(92) || chr(92)),
          '%', chr(92) || '%'
        ),
        '_', chr(92) || '_'
      ) || '%' as pat,
      lower(trim(coalesce(p_q, ''))) as normalized
  ),
  v as (
    select community_id,
      count(*) filter (where valid) as n,
      count(*) filter (where valid and created_at > now() - interval '7 days') as g
    from public.votes
    group by community_id
  ),
  r as (
    select
      m.id, m.title, m.username, m.description, m.category_id,
      coalesce(nullif(m.category_ids, '{}'::integer[]), array[m.category_id]) as category_ids,
      m.card_theme, m.card_emoji, m.card_frame, m.kind, m.tags,
      m.created_at, m.approved_at,
      coalesce(v.n, 0) as votes, coalesce(v.g, 0) as growth,
      rank() over (order by coalesce(v.n, 0) desc, coalesce(m.approved_at, m.created_at) desc) as rank
    from public.communities m
    left join v on v.community_id = m.id
    where m.status = 'approved' and m.deleted_at is null
  )
  select
    r.id, r.title, r.username, r.description, r.category_id, c.title,
    r.tags, r.votes, r.rank, r.growth, r.created_at,
    r.card_theme, r.card_emoji, r.card_frame, r.kind
  from r
  left join public.categories c on c.id = r.category_id,
  q
  where
    (p_cat is null or p_cat = any(r.category_ids))
    and (
      nullif(trim(p_q), '') is null
      or r.title ilike q.pat
      or r.description ilike q.pat
      or exists (
        select 1 from public.categories category_match
        where category_match.id = any(r.category_ids)
          and category_match.title ilike q.pat
      )
      or exists (select 1 from unnest(r.tags) t where t ilike q.pat)
      or (length(q.normalized) >= 5 and extensions.word_similarity(q.normalized, lower(r.title)) >= 0.32)
      or (length(q.normalized) >= 5 and extensions.word_similarity(q.normalized, lower(coalesce(r.username, ''))) >= 0.32)
    )
    and (p_sort <> 'rank_top' or r.votes > 0)
    and (p_sort <> 'growth' or r.growth > 0)
  order by
    case when nullif(trim(p_q), '') is not null then
      case when lower(r.title) = q.normalized then 3 when r.title ilike q.pat then 2 else 1 end
    end desc nulls last,
    case when nullif(trim(p_q), '') is not null
      then extensions.word_similarity(q.normalized, lower(r.title))
    end desc nulls last,
    case when p_sort = 'new' then extract(epoch from coalesce(r.approved_at, r.created_at)) end desc nulls last,
    case when p_sort = 'growth' then r.growth end desc nulls last,
    case when p_sort = 'growth' then r.votes end desc nulls last,
    case when p_sort in ('top', 'rank_top') then r.votes end desc nulls last,
    case when p_sort <> 'new' then r.growth end desc nulls last,
    coalesce(r.approved_at, r.created_at) desc,
    r.id desc
  limit least(greatest(coalesce(p_limit, 100), 1), 1000);
$function$;

revoke all on function public.tx_catalog(text, integer, text, integer) from public;
grant execute on function public.tx_catalog(text, integer, text, integer) to anon, authenticated, service_role;
revoke all on function public.tx_queue(bigint) from public, anon, authenticated;
grant execute on function public.tx_queue(bigint) to service_role;

notify pgrst, 'reload schema';
commit;
