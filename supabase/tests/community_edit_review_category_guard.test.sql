begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

insert into public.profiles (tid, name, role)
values
  (930000000000101, 'Edit Review Guard Admin', 'master_admin'),
  (930000000000102, 'Edit Review Guard Owner', 'user');

create temporary table edit_review_guard_categories as
with normal_category as (
  select id
  from public.categories
  where active and slug not like 'bot-%'
  order by sort, id
  limit 1
),
bot_active as (
  insert into public.categories (slug, title, active)
  values ('bot-review-guard-active', 'Review Guard Active Bot Category', true)
  returning id
),
bot_inactive as (
  insert into public.categories (slug, title, active)
  values ('bot-review-guard-inactive', 'Review Guard Inactive Bot Category', false)
  returning id
)
select
  normal_category.id as normal_category_id,
  bot_active.id as bot_active_category_id,
  bot_inactive.id as bot_inactive_category_id
from normal_category cross join bot_active cross join bot_inactive;

create temporary table edit_review_guard_cases (
  scenario text primary key,
  community_id bigint not null,
  payload_category_id integer not null,
  revision_id bigint
);

with scenarios as (
  select 'mismatch'::text as scenario, normal_category_id as payload_category_id
  from pg_temp.edit_review_guard_categories
  union all
  select 'inactive', bot_inactive_category_id
  from pg_temp.edit_review_guard_categories
  union all
  select 'valid', bot_active_category_id
  from pg_temp.edit_review_guard_categories
),
inserted as (
  insert into public.communities (
    owner_tid, username, link, title, description, kind, status,
    approved_at, category_id, category_ids, website_url
  )
  select
    930000000000102,
    'review_guard_' || scenarios.scenario,
    'https://t.me/review_guard_' || scenarios.scenario,
    'Original ' || scenarios.scenario,
    'Original description',
    'channel',
    'approved',
    now(),
    categories.normal_category_id,
    array[categories.normal_category_id],
    case when scenarios.scenario = 'valid' then 'https://legacy.example' else null end
  from scenarios
  cross join pg_temp.edit_review_guard_categories categories
  returning id, username
)
insert into pg_temp.edit_review_guard_cases (scenario, community_id, payload_category_id)
select scenarios.scenario, inserted.id, scenarios.payload_category_id
from inserted
join scenarios on inserted.username = 'review_guard_' || scenarios.scenario;

with inserted as (
  insert into public.community_edit_revisions (community_id, owner_tid, payload)
  select
    cases.community_id,
    930000000000102,
    jsonb_build_object(
      'title', 'Proposed ' || cases.scenario,
      'description', 'Proposed description',
      'kind', 'bot',
      'category_ids', jsonb_build_array(cases.payload_category_id),
      'avatar_path', null
    )
  from pg_temp.edit_review_guard_cases cases
  returning id, community_id
)
update pg_temp.edit_review_guard_cases cases
set revision_id = inserted.id
from inserted
where inserted.community_id = cases.community_id;

select throws_ok(
  format(
    'select public.tx_review_community_edit(%s, %s, %L, NULL)',
    930000000000101,
    (select revision_id from pg_temp.edit_review_guard_cases where scenario = 'mismatch'),
    'approved'
  ),
  'TX008',
  'Категории редакции неактивны или не соответствуют типу сообщества',
  'approval rejects a bot revision that points to a community category'
);

select is(
  (select status from public.community_edit_revisions where id = (
    select revision_id from pg_temp.edit_review_guard_cases where scenario = 'mismatch'
  )),
  'pending'::text,
  'a rejected approval attempt leaves the pending revision untouched'
);

select throws_ok(
  format(
    'select public.tx_review_community_edit(%s, %s, %L, NULL)',
    930000000000101,
    (select revision_id from pg_temp.edit_review_guard_cases where scenario = 'inactive'),
    'approved'
  ),
  'TX008',
  'Категории редакции неактивны или не соответствуют типу сообщества',
  'approval rejects a revision that points to an inactive bot category'
);

select lives_ok(
  format(
    'select public.tx_review_community_edit(%s, %s, %L, NULL)',
    930000000000101,
    (select revision_id from pg_temp.edit_review_guard_cases where scenario = 'valid'),
    'approved'
  ),
  'approval accepts a revision whose bot category is active and matches its kind'
);

select is(
  (select kind from public.communities where id = (
    select community_id from pg_temp.edit_review_guard_cases where scenario = 'valid'
  )),
  'bot'::text,
  'valid approval applies the proposed bot kind'
);

select is(
  (select category_id from public.communities where id = (
    select community_id from pg_temp.edit_review_guard_cases where scenario = 'valid'
  )),
  (select bot_active_category_id from pg_temp.edit_review_guard_categories),
  'valid approval applies the matching bot category'
);

select is(
  (select category_ids from public.communities where id = (
    select community_id from pg_temp.edit_review_guard_cases where scenario = 'valid'
  )),
  array[(select bot_active_category_id from pg_temp.edit_review_guard_categories)],
  'valid approval stores the matching category array'
);

select is(
  (select website_url from public.communities where id = (
    select community_id from pg_temp.edit_review_guard_cases where scenario = 'valid'
  )),
  'https://legacy.example'::text,
  'legacy revision without website_url preserves the current website'
);

select * from finish();
rollback;
