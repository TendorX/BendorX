import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('vote and favorite actions prevent duplicate concurrent requests per community', async () => {
  const source = await readFile(
    path.join(root, 'src/features/communities/hooks/useCommunityActions.js'),
    'utf8',
  );

  assert.match(source, /const voteRequestsRef = useRef\(new Set\(\)\)/);
  assert.match(source, /voteRequestsRef\.current\.has\(voteId\)/);
  assert.match(source, /voteRequestsRef\.current\.add\(voteId\)/);
  assert.match(source, /voteRequestsRef\.current\.delete\(voteId\)/);
  assert.match(source, /const favoriteRequestsRef = useRef\(new Set\(\)\)/);
  assert.match(source, /favoriteRequestsRef\.current\.has\(favoriteId\)/);
  assert.match(source, /favoriteRequestsRef\.current\.add\(favoriteId\)/);
  assert.match(source, /favoriteRequestsRef\.current\.delete\(favoriteId\)/);
});
