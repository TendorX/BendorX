begin;
create extension if not exists pgtap with schema extensions;
select plan(2);

insert into public.profiles (tid, name, role)
values
  (930000000000201, 'Queue Website Admin', 'master_admin'),
  (930000000000202, 'Queue Website Owner', 'user');

create temporary table queue_website_category as
select id
from public.categories
where active and slug not like 'bot-%'
order by sort, id
limit 1;

insert into public.communities (
  owner_tid, username, link, title, description, kind, status,
  category_id, category_ids, website_url
)
select
  930000000000202,
  'queue_website_url_regression',
  'https://t.me/queue_website_url_regression',
  'Queue website current title',
  'Current description',
  'channel',
  'approved',
  id,
  array[id],
  'https://old.example'
from pg_temp.queue_website_category;

insert into public.community_edit_revisions (community_id, owner_tid, payload)
select
  c.id,
  930000000000202,
  jsonb_build_object(
    'title', 'Queue website proposed title',
    'description', 'Proposed description',
    'kind', 'channel',
    'category_ids', to_jsonb(c.category_ids),
    'avatar_path', c.avatar_path,
    'website_url', 'https://new.example'
  )
from public.communities c
where c.username = 'queue_website_url_regression';

create temporary table queue_website_payload as
select public.tx_edit_queue_page(930000000000201, null, null, 50) as result;

select is(
  (
    select item.value->'current'->>'website_url'
    from pg_temp.queue_website_payload payload
    cross join lateral jsonb_array_elements(payload.result->'items') as item(value)
    where item.value->>'community_id' = (
      select id::text from public.communities where username = 'queue_website_url_regression'
    )
  ),
  'https://old.example'::text,
  'moderation queue exposes the current website URL'
);

select is(
  (
    select item.value->'proposed'->>'website_url'
    from pg_temp.queue_website_payload payload
    cross join lateral jsonb_array_elements(payload.result->'items') as item(value)
    where item.value->>'community_id' = (
      select id::text from public.communities where username = 'queue_website_url_regression'
    )
  ),
  'https://new.example'::text,
  'moderation queue exposes the proposed website URL'
);

select * from finish();
rollback;
