begin;
create extension if not exists pgtap with schema extensions;
select plan(2);

insert into public.profiles (tid, name, role)
values
  (930000000000001, 'Pending Edit Test Admin', 'master_admin'),
  (930000000000002, 'Pending Edit Test Owner', 'user');

insert into public.communities (
  owner_tid, username, link, title, description, kind, status, category_id, category_ids
)
select
  930000000000002,
  'pending_admin_edit_regression',
  'https://t.me/pending_admin_edit_regression',
  'Original community title',
  'Original description',
  'channel',
  'approved',
  c.id,
  array[c.id]
from public.categories c
where c.active and c.slug not like 'bot-%'
order by c.sort, c.id
limit 1;

insert into public.community_edit_revisions (community_id, owner_tid, payload)
select
  c.id,
  930000000000002,
  jsonb_build_object(
    'title', 'Owner proposed title',
    'description', 'Owner proposed description',
    'kind', 'channel',
    'category_ids', to_jsonb(c.category_ids),
    'avatar_path', c.avatar_path,
    'website_url', c.website_url
  )
from public.communities c
where c.username = 'pending_admin_edit_regression';

select throws_ok(
  format(
    'select public.tx_admin_edit_community(%s, %s, %L, %L, %L, ARRAY[%s]::integer[], NULL, false, NULL, %L)',
    930000000000001,
    (select id from public.communities where username = 'pending_admin_edit_regression'),
    'Admin proposed title',
    'Admin proposed description',
    'channel',
    (select category_id from public.communities where username = 'pending_admin_edit_regression'),
    'Regression test: pending owner revision must be reviewed first'
  ),
  'TX409',
  'По сообществу уже есть ожидающая заявка на редактирование. Сначала дождитесь решения модерации.',
  'admin direct edit is rejected while an owner revision is pending'
);

select is(
  (select title from public.communities where username = 'pending_admin_edit_regression'),
  'Original community title'::text,
  'rejected admin edit leaves the current community profile unchanged'
);

select * from finish();
rollback;
