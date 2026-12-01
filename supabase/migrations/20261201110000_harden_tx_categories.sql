-- Keep public category counts consistent with the visible catalog.
-- Also pin SECURITY DEFINER resolution to an empty search_path.
begin;

create or replace function public.tx_categories()
returns table(id integer, slug text, title text, icon text, groups bigint)
language sql
stable
security definer
set search_path = ''
as $function$
  select
    c.id,
    c.slug,
    c.title,
    c.icon,
    (
      select count(*)
      from public.communities m
      where m.status = 'approved'
        and m.deleted_at is null
        and c.id = any(
          coalesce(
            nullif(m.category_ids, '{}'::integer[]),
            array[m.category_id]
          )
        )
    )
  from public.categories c
  where c.active
  order by c.sort, c.id
$function$;

commit;

-- Preserve multi-category discovery when replacing the adaptive catalog function.
-- A community is visible in every assigned category, not only its primary category.
create or replace function public.tx_catalog(
    p_q text default null,
    p_cat integer default null,
    p_sort text default 'top',
    p_limit integer default 100
)
returns table(
    id bigint,
    title text,
    username text,
    description text,
    category_id integer,
    category text,
    tags text[],
    votes bigint,
    rank bigint,
    growth bigint,
    created_at timestamptz,
    card_theme text,
    card_emoji text,
    card_frame text
)
language sql
stable
security definer
set search_path = ''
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
        select
            community_id,
            count(*) filter (where valid) as n,
            count(*) filter (
                where valid
                  and created_at > now() - interval '7 days'
            ) as g
        from public.votes
        group by community_id
    ),
    r as (
        select
            m.id,
            m.title,
            m.username,
            m.description,
            m.category_id,
            coalesce(nullif(m.category_ids, '{}'::integer[]), array[m.category_id]) as category_ids,
            m.card_theme,
            m.card_emoji,
            m.card_frame,
            m.tags,
            m.created_at,
            m.approved_at,
            coalesce(v.n, 0) as votes,
            coalesce(v.g, 0) as growth,
            rank() over (
                order by coalesce(v.n, 0) desc, coalesce(m.approved_at, m.created_at) desc
            ) as rank
        from public.communities m
        left join v on v.community_id = m.id
        where m.status = 'approved'
          and m.deleted_at is null
    )
    select
        r.id,
        r.title,
        r.username,
        r.description,
        r.category_id,
        c.title,
        r.tags,
        r.votes,
        r.rank,
        r.growth,
        r.created_at,
        r.card_theme,
        r.card_emoji,
        r.card_frame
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
                select 1
                from public.categories category_match
                where category_match.id = any(r.category_ids)
                  and category_match.title ilike q.pat
            )
            or exists (
                select 1
                from unnest(r.tags) t
                where t ilike q.pat
            )
            or (
                length(q.normalized) >= 5
                and extensions.word_similarity(q.normalized, lower(r.title)) >= 0.32
            )
            or (
                length(q.normalized) >= 5
                and extensions.word_similarity(q.normalized, lower(coalesce(r.username, ''))) >= 0.32
            )
        )
        and (p_sort <> 'rank_top' or r.votes > 0)
        and (p_sort <> 'growth' or r.growth > 0)
    order by
        case
            when nullif(trim(p_q), '') is not null then
                case
                    when lower(r.title) = q.normalized then 3
                    when r.title ilike q.pat then 2
                    else 1
                end
        end desc nulls last,
        case
            when nullif(trim(p_q), '') is not null
            then extensions.word_similarity(q.normalized, lower(r.title))
        end desc nulls last,
        case
            when p_sort = 'new'
            then extract(epoch from coalesce(r.approved_at, r.created_at))
        end desc nulls last,
        case when p_sort = 'growth' then r.growth end desc nulls last,
        case when p_sort = 'growth' then r.votes end desc nulls last,
        case when p_sort in ('top', 'rank_top') then r.votes end desc nulls last,
        case when p_sort <> 'new' then r.growth end desc nulls last,
        coalesce(r.approved_at, r.created_at) desc,
        r.id desc
    limit least(greatest(coalesce(p_limit, 100), 1), 1000);
$function$;
