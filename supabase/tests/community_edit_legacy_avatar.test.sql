begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

insert into public.profiles (tid, name, role)
values
  (930000000000103, 'Avatar Review Guard Admin', 'master_admin'),
  (930000000000104, 'Avatar Review Guard Owner', 'user');

create temporary table avatar_review_guard_category as
select id
from public.categories
where active and slug not like 'bot-%'
order by sort, id
limit 1;

create temporary table avatar_review_guard_cases (
  scenario text primary key,
  community_id bigint not null,
  revision_id bigint,
  original_avatar text not null
);

insert into public.communities (
  owner_tid, username, link, title, description, kind, status,
  approved_at, category_id, category_ids, avatar_path, website_url
)
select
  930000000000104,
  'avatar_review_' || scenario.scenario,
  'https://t.me/avatar_review_' || scenario.scenario,
  'Original ' || scenario.scenario,
  'Original description',
  'channel',
  'approved',
  now(),
  category.id,
  array[category.id],
  scenario.original_avatar,
  'https://preserve.example'
from (
  values
    ('legacy_missing', 'a/930000000000104/11111111-1111-4111-8111-111111111111.jpg'),
    ('explicit_null', 'a/930000000000104/22222222-2222-4222-8222-222222222222.jpg')
) as scenario(scenario, original_avatar)
cross join pg_temp.avatar_review_guard_category category;

insert into pg_temp.avatar_review_guard_cases (scenario, community_id, original_avatar)
select
  split_part(c.username, 'avatar_review_', 2),
  c.id,
  c.avatar_path
from public.communities c
where c.username in ('avatar_review_legacy_missing', 'avatar_review_explicit_null');

insert into public.community_edit_revisions (community_id, owner_tid, payload)
select
  cases.community_id,
  930000000000104,
  jsonb_build_object(
    'title', 'Proposed ' || cases.scenario,
    'description', 'Proposed description',
    'kind', 'channel',
    'category_ids', jsonb_build_array(category.id)
  ) || case
    when cases.scenario = 'explicit_null' then jsonb_build_object('avatar_path', null)
    else '{}'::jsonb
  end
from pg_temp.avatar_review_guard_cases cases
cross join pg_temp.avatar_review_guard_category category;

update pg_temp.avatar_review_guard_cases cases
set revision_id = revision.id
from public.community_edit_revisions revision
where revision.community_id = cases.community_id
  and revision.status = 'pending';

select throws_ok(
  format(
    'select public.tx_admin_edit_community(%s, %s, %L, %L, %L, %L::integer[], NULL, false, NULL, %L)',
    930000000000103,
    (select community_id from pg_temp.avatar_review_guard_cases where scenario = 'legacy_missing'),
    'Admin overwrite attempt',
    'Admin overwrite attempt',
    'channel',
    (select '{' || id::text || '}' from pg_temp.avatar_review_guard_category),
    'Проверка блокировки ожидающей редакции'
  ),
  'TX409',
  'По сообществу уже есть ожидающая заявка на редактирование. Сначала дождитесь решения модерации.',
  'administrative edit is blocked while an owner revision is pending'
);

select lives_ok(
  format(
    'select public.tx_review_community_edit(%s, %s, %L, NULL)',
    930000000000103,
    (select revision_id from pg_temp.avatar_review_guard_cases where scenario = 'legacy_missing'),
    'approved'
  ),
  'approval accepts a legacy revision without avatar_path'
);

select is(
  (select c.avatar_path
   from public.communities c
   join pg_temp.avatar_review_guard_cases cases on cases.community_id = c.id
   where cases.scenario = 'legacy_missing'),
  (select original_avatar from pg_temp.avatar_review_guard_cases where scenario = 'legacy_missing'),
  'legacy revision without avatar_path preserves the existing avatar'
);

select throws_ok(
  format(
    'select public.tx_review_community_edit(%s, %s, %L, NULL)',
    930000000000103,
    (select revision_id from pg_temp.avatar_review_guard_cases where scenario = 'legacy_missing'),
    'approved'
  ),
  'TX006',
  'Изменение уже обработано или не найдено',
  'a second approval attempt cannot apply the same revision again'
);

select lives_ok(
  format(
    'select public.tx_review_community_edit(%s, %s, %L, NULL)',
    930000000000103,
    (select revision_id from pg_temp.avatar_review_guard_cases where scenario = 'explicit_null'),
    'approved'
  ),
  'approval accepts an explicit avatar removal'
);

select is(
  (select c.avatar_path
   from public.communities c
   join pg_temp.avatar_review_guard_cases cases on cases.community_id = c.id
   where cases.scenario = 'explicit_null'),
  null::text,
  'explicit null avatar_path still removes the avatar'
);

select * from finish();
rollback;
