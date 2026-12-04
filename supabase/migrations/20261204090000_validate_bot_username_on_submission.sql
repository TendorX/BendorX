do $migration$
declare
  v_definition text;
begin
  select pg_get_functiondef(
    'public.tx_submit_multi_complete(bigint,text,text,text,integer[],text[],text,text,text,text,text,text,text,boolean,bigint)'::regprocedure
  ) into v_definition;

  v_definition := replace(
    v_definition,
    'v_kind := case when p_kind in (''group'', ''supergroup'', ''channel'', ''bot'') then p_kind else ''group'' end;',
    'v_kind := case when p_kind in (''group'', ''supergroup'', ''channel'', ''bot'') then p_kind else ''group'' end;
  if v_kind = ''bot'' and v_username !~ ''bot$'' then
    raise exception ''Username Telegram-бота должен заканчиваться на bot'' using errcode = ''TX002'';
  end if;'
  );

  if position('v_username !~ ''bot$''' in v_definition) = 0 then
    raise exception 'Could not add Telegram bot username validation';
  end if;

  execute v_definition;
end;
$migration$;