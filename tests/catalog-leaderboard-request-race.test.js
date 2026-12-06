import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('only the latest leaderboard request can update results and loading state', async () => {
  const source = await readFile(
    path.join(root, 'src/features/catalog/useCatalogData.js'),
    'utf8',
  );

  assert.match(source, /const leaderboardRequestIdRef = useRef\(0\)/);
  assert.match(source, /const requestId = \+\+leaderboardRequestIdRef\.current/);
  assert.match(source, /if \(requestId !== leaderboardRequestIdRef\.current\) return;/);
  assert.match(source, /if \(requestId === leaderboardRequestIdRef\.current\) throw err/);
  assert.match(source, /if \(requestId === leaderboardRequestIdRef\.current\) setLeaderboardLoading\(false\)/);
});
