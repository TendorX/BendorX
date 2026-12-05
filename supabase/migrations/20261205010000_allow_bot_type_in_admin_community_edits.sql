-- Keep direct admin edits compatible with the bot kind introduced in 20261204082900.
-- Some deployed databases already contain this RPC outside the tracked migration set.
-- The conditional lookup keeps a clean migration reset safe when that legacy RPC is absent.
do $migration$
declare
  v_oid regprocedure := to_regprocedure(
    'public.tx_admin_edit_community(bigint,bigint,text,text,text,integer[],text,boolean,text,text)'
  );
  v_definition text;
  v_updated_definition text;
begin
  if v_oid is null then
    raise notice 'tx_admin_edit_community is not present in this database; bot-kind patch skipped';
    return;
  end if;

  select pg_get_functiondef(v_oid) into v_definition;

  if position('''bot''' in v_definition) > 0 then
    return;
  end if;

  v_updated_definition := replace(
    v_definition,
    'if p_kind not in (''channel'', ''group'', ''supergroup'') then',
    'if p_kind not in (''channel'', ''group'', ''supergroup'', ''bot'') then'
  );

  if v_updated_definition = v_definition then
    raise exception 'Could not extend tx_admin_edit_community kind validation';
  end if;

  execute v_updated_definition;
end;
$migration$;
