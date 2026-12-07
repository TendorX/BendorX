import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('leaderboard state and loader are isolated in the rating feature hook', async () => {
  const [hook, app] = await Promise.all([
    read('../src/features/rating/useLeaderboard.js'),
    read('../src/App.jsx'),
  ]);

  assert.match(hook, /useState\('votes'\)/);
  assert.match(hook, /useState\('all'\)/);
  assert.match(hook, /useState\('communities'\)/);
  assert.match(hook, /useState\(false\)/);
  assert.match(hook, /supabase\.rpc\('tx_leaderboard'/);
  assert.match(hook, /p_metric: metric/);
  assert.match(hook, /p_period: period/);
  assert.match(hook, /p_limit: 10/);
  assert.match(hook, /p_kind: kind/);
  assert.match(hook, /setLeaderboardLoading\(true\)/);
  assert.match(hook, /finally\s*\{[\s\S]*setLeaderboardLoading\(false\)/);

  assert.match(app, /import useLeaderboard from '\.\/features\/rating\/useLeaderboard\.js'/);
  assert.match(app, /useLeaderboard\(supabase\)/);
  assert.doesNotMatch(app, /const \[leaderboard, setLeaderboard\] = useState/);
  assert.doesNotMatch(app, /const loadLeaderboard = useCallback/);
  assert.doesNotMatch(app, /supabase\.rpc\('tx_leaderboard'/);
});

test('rating screen remains wired to the extracted leaderboard state and loader', async () => {
  const app = await read('../src/App.jsx');
  const rating = await read('../src/components/RatingPage.jsx');

  for (const prop of [
    'leaderboardKind', 'setLeaderboardKind',
    'leaderboardMetric', 'setLeaderboardMetric',
    'leaderboardPeriod', 'setLeaderboardPeriod',
    'leaderboardLoading', 'leaderboard',
  ]) {
    assert.match(app, new RegExp(prop));
    assert.match(rating, new RegExp(prop));
  }

  assert.match(app, /if \(tab === 'rating'\) loadLeaderboard\(\)/);
});
