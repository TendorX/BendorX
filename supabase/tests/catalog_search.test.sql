begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

insert into public.profiles (tid, name, role)
values (990000000000001, 'Catalog Search Test Owner', 'user');

create temporary table catalog_search_test_rows (
  id bigint primary key,
  username text not null
);

with inserted as (
  insert into public.communities (
    owner_tid, username, link, title, description, kind, status, approved_at, deleted_at
  )
  values
    (990000000000001, 'search_typo_case', 'https://t.me/search_typo_case', 'Таншкент', 'Тест опечатки', 'channel', 'approved', now(), null),
    (990000000000001, 'search_username_case', 'https://t.me/search_username_case', 'Тестовый канал', 'Тест поиска по username', 'channel', 'approved', now(), null),
    (990000000000001, 'search_hidden_case', 'https://t.me/search_hidden_case', 'Ташкент', 'Скрытая запись', 'channel', 'hidden', null, null),
    (990000000000001, 'search_deleted_case', 'https://t.me/search_deleted_case', 'Ташкент', 'Удалённая запись', 'channel', 'approved', now(), now())
  returning id, username
)
insert into pg_temp.catalog_search_test_rows (id, username)
select id, username from inserted;

select ok(
  exists (
    select 1
    from public.tx_catalog('Ташкент', null, 'top', 1000) result
    join pg_temp.catalog_search_test_rows test_row on test_row.id = result.id
    where test_row.username = 'search_typo_case'
  ),
  'adaptive title search finds a community with a small spelling error'
);

select ok(
  exists (
    select 1
    from public.tx_catalog('@search_username_case', null, 'top', 1000) result
    join pg_temp.catalog_search_test_rows test_row on test_row.id = result.id
    where test_row.username = 'search_username_case'
  ),
  'username search accepts a leading at-sign'
);

select ok(
  exists (
    select 1
    from public.tx_catalog('search_username', null, 'top', 1000) result
    join pg_temp.catalog_search_test_rows test_row on test_row.id = result.id
    where test_row.username = 'search_username_case'
  ),
  'username search accepts a partial username without an at-sign'
);

select is(
  (
    select count(*)::integer
    from public.tx_catalog('Ташкент', null, 'top', 1000) result
    join pg_temp.catalog_search_test_rows test_row on test_row.id = result.id
  ),
  1,
  'search does not return hidden or soft-deleted communities'
);

select * from finish();
rollback;
