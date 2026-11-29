CREATE OR REPLACE FUNCTION public.tx_owner_community_edit_detail(p_tid bigint, p_community_id bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_community public.communities%rowtype;
begin
  select * into v_community
  from public.communities
  where id = p_community_id
    and owner_tid = p_tid
    and deleted_at is null;
  if not found then
    raise exception 'Сообщество не найдено или у вас нет прав на редактирование' using errcode = 'TX403';
  end if;

  return jsonb_build_object(
    'id', v_community.id,
    'title', v_community.title,
    'username', v_community.username,
    'description', v_community.description,
    'kind', v_community.kind,
    'category_ids', coalesce(nullif(v_community.category_ids, '{}'::integer[]), array[v_community.category_id]),
    'tags', v_community.tags,
    'avatar_path', v_community.avatar_path,
    'card_theme', v_community.card_theme,
    'card_frame', v_community.card_frame,
    'card_emoji', v_community.card_emoji,
    'status', v_community.status
  );
end;
$function$

revoke all on function public.tx_owner_community_edit_detail(bigint,bigint) from public, anon, authenticated;
grant execute on function public.tx_owner_community_edit_detail(bigint,bigint) to service_role;
