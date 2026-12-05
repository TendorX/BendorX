-- Keep archived communities' pending owner edits out of the actionable moderation queue.
-- The revision remains pending so it can be reviewed if the community is restored.
begin;

create or replace function public.tx_edit_queue(p_actor bigint)
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $function$
begin
  if not public.tx_is_staff(p_actor) then
    raise exception 'Недостаточно прав' using errcode = 'TX403';
  end if;

  return coalesce((
    select jsonb_agg(
      jsonb_build_object(
        'type', 'edit',
        'id', r.id,
        'revision_id', r.id,
        'community_id', c.id,
        'title', c.title,
        'username', c.username,
        'description', c.description,
        'avatar_path', c.avatar_path,
        'kind', c.kind,
        'category', (
          select string_agg(cat.title, ', ' order by cat.sort, cat.id)
          from public.categories cat
          where cat.id = any(coalesce(nullif(c.category_ids, '{}'::integer[]), array[c.category_id]))
        ),
        'owner', p.name,
        'owner_tid', r.owner_tid,
        'at', r.created_at,
        'current', jsonb_build_object(
          'title', c.title, 'description', c.description, 'kind', c.kind,
          'category_ids', c.category_ids, 'avatar_path', c.avatar_path
        ),
        'proposed', r.payload
      )
      order by r.created_at, r.id
    )
    from public.community_edit_revisions r
    join public.communities c on c.id = r.community_id
    left join public.profiles p on p.tid = r.owner_tid
    where r.status = 'pending'
      and c.deleted_at is null
  ), '[]'::jsonb);
end;
$function$;

revoke all on function public.tx_edit_queue(bigint) from public, anon, authenticated;
grant execute on function public.tx_edit_queue(bigint) to service_role;

notify pgrst, 'reload schema';
commit;
