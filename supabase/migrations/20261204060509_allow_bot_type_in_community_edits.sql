do $migration$
declare
  v_definition text;
begin
  select pg_get_functiondef(
    'public.tx_submit_community_edit_with_changes(bigint,bigint,jsonb)'::regprocedure
  ) into v_definition;

  v_definition := replace(
    v_definition,
    'if v_kind not in (''channel'',''group'',''supergroup'') then',
    'if v_kind not in (''channel'',''group'',''supergroup'',''bot'') then'
  );

  if position('bot' in v_definition) = 0 then
    raise exception 'Could not extend community edit kind validation';
  end if;

  execute v_definition;
end;
$migration$;