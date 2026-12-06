BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SELECT plan(8);

INSERT INTO public.profiles (tid, name, role)
VALUES
  (990000000000010, 'Leaderboard Test Owner', 'user'),
  (990000000000011, 'Leaderboard Test Voter One', 'user'),
  (990000000000012, 'Leaderboard Test Voter Two', 'user'),
  (990000000000013, 'Leaderboard Test Voter Three', 'user');

CREATE TEMP TABLE leaderboard_test_rows (
  username text PRIMARY KEY,
  kind text NOT NULL,
  community_id bigint NOT NULL
);

WITH inserted AS (
  INSERT INTO public.communities (
    owner_tid, username, link, title, description, kind,
    category_id, category_ids, status, approved_at, deleted_at
  )
  SELECT
    990000000000010,
    seed.username,
    'https://t.me/' || seed.username,
    seed.title,
    'Leaderboard regression fixture',
    seed.kind,
    category.id,
    ARRAY[category.id],
    'approved',
    now(),
    seed.deleted_at
  FROM (
    VALUES
      ('lb_test_bot', 'bot', 'bot-ai', 'Leaderboard Test Bot', NULL::timestamptz),
      ('lb_test_channel', 'channel', 'games', 'Leaderboard Test Channel', NULL::timestamptz),
      ('lb_test_deleted_bot', 'bot', 'bot-ai', 'Leaderboard Test Deleted Bot', now())
  ) AS seed(username, kind, category_slug, title, deleted_at)
  JOIN public.categories category ON category.slug = seed.category_slug
  RETURNING id, username
)
INSERT INTO pg_temp.leaderboard_test_rows (username, kind, community_id)
SELECT
  username,
  CASE WHEN username LIKE '%bot%' THEN 'bot' ELSE 'communities' END,
  id
FROM inserted;

INSERT INTO public.votes (community_id, tid, created_at, valid)
SELECT community_id, 990000000000011, now() - interval '1 day', true
FROM pg_temp.leaderboard_test_rows WHERE username = 'lb_test_bot';

INSERT INTO public.votes (community_id, tid, created_at, valid)
SELECT community_id, 990000000000012, now() - interval '8 days', true
FROM pg_temp.leaderboard_test_rows WHERE username = 'lb_test_bot';

INSERT INTO public.votes (community_id, tid, created_at, valid)
SELECT community_id, 990000000000013, now() - interval '1 day', false
FROM pg_temp.leaderboard_test_rows WHERE username = 'lb_test_bot';

INSERT INTO public.votes (community_id, tid, created_at, valid)
SELECT community_id, 990000000000011, now() - interval '1 day', true
FROM pg_temp.leaderboard_test_rows WHERE username = 'lb_test_channel';

INSERT INTO public.votes (community_id, tid, created_at, valid)
SELECT community_id, 990000000000012, now() - interval '1 day', true
FROM pg_temp.leaderboard_test_rows WHERE username = 'lb_test_deleted_bot';

INSERT INTO public.community_click_events (community_id, created_at)
SELECT community_id, now() - interval '1 day'
FROM pg_temp.leaderboard_test_rows WHERE username = 'lb_test_bot'
UNION ALL
SELECT community_id, now() - interval '2 days'
FROM pg_temp.leaderboard_test_rows WHERE username = 'lb_test_bot'
UNION ALL
SELECT community_id, now() - interval '8 days'
FROM pg_temp.leaderboard_test_rows WHERE username = 'lb_test_bot'
UNION ALL
SELECT community_id, now() - interval '1 day'
FROM pg_temp.leaderboard_test_rows WHERE username = 'lb_test_channel'
UNION ALL
SELECT community_id, now() - interval '1 day'
FROM pg_temp.leaderboard_test_rows WHERE username = 'lb_test_deleted_bot';

SELECT is(
  (SELECT count(*)::bigint FROM public.tx_leaderboard('votes', 'all', 10, 'bots')),
  1::bigint,
  'bot leaderboard contains bots only and excludes archived records'
);

SELECT is(
  (SELECT count(*)::bigint FROM public.tx_leaderboard('votes', 'all', 10, 'communities')),
  1::bigint,
  'community leaderboard contains channels and chats, not bots'
);

SELECT is(
  (SELECT metric_value FROM public.tx_leaderboard('votes', 'all', 10, 'bots')
   WHERE id = (SELECT community_id FROM pg_temp.leaderboard_test_rows WHERE username = 'lb_test_bot')),
  2::bigint,
  'vote leaderboard counts valid votes across all time and ignores invalid votes'
);

SELECT is(
  (SELECT metric_value FROM public.tx_leaderboard('votes', '7d', 10, 'bots')
   WHERE id = (SELECT community_id FROM pg_temp.leaderboard_test_rows WHERE username = 'lb_test_bot')),
  1::bigint,
  'seven-day vote leaderboard excludes older votes'
);

SELECT is(
  (SELECT metric_value FROM public.tx_leaderboard('clicks', '7d', 10, 'bots')
   WHERE id = (SELECT community_id FROM pg_temp.leaderboard_test_rows WHERE username = 'lb_test_bot')),
  2::bigint,
  'seven-day click leaderboard counts recent Telegram visits'
);

SELECT is(
  (SELECT metric_value FROM public.tx_leaderboard('clicks', '30d', 10, 'bots')
   WHERE id = (SELECT community_id FROM pg_temp.leaderboard_test_rows WHERE username = 'lb_test_bot')),
  3::bigint,
  'thirty-day click leaderboard includes visits from the previous month'
);

SELECT is(
  (SELECT metric_value FROM public.tx_leaderboard('clicks', '7d', 10, 'communities')
   WHERE id = (SELECT community_id FROM pg_temp.leaderboard_test_rows WHERE username = 'lb_test_channel')),
  1::bigint,
  'community click leaderboard counts visits independently from bots'
);

SELECT ok(
  NOT EXISTS (
    SELECT 1
    FROM public.tx_leaderboard('clicks', 'all', 10, 'bots') ranked
    JOIN pg_temp.leaderboard_test_rows fixture ON fixture.community_id = ranked.id
    WHERE fixture.username = 'lb_test_deleted_bot'
  ),
  'soft-deleted bots never appear in the leaderboard'
);

SELECT * FROM finish();
ROLLBACK;
