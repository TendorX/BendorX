import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('late owner-status response cannot open a report for a different community', async () => {
  const source = await readFile(
    path.join(root, 'src/features/moderation/useModerationActions.js'),
    'utf8',
  );

  assert.match(source, /const reportOwnerCheckRequestRef = useRef\(0\)/);
  assert.match(source, /const detailsRef = useRef\(details\)/);
  assert.match(source, /detailsRef\.current = details/);
  assert.match(source, /const communityId = Number\(details\.id\)/);
  assert.match(source, /requestId !== reportOwnerCheckRequestRef\.current[\s\S]*Number\(detailsRef\.current\?\.id\) !== communityId/);
  assert.match(source, /if \(requestId === reportOwnerCheckRequestRef\.current[\s\S]*Number\(detailsRef\.current\?\.id\) === communityId/);
});

test('closing the report modal invalidates a pending owner-status check', async () => {
  const source = await readFile(
    path.join(root, 'src/features/moderation/useModerationActions.js'),
    'utf8',
  );

  assert.match(source, /import \{ useEffect, useRef \} from 'react'/);
  assert.match(source, /api, notify, reloadEverything,[\s\S]*?reportOpen/);
  assert.match(source, /useEffect\(\(\) => \{\s*if \(!reportOpen\) reportOwnerCheckRequestRef\.current \+= 1;\s*\}, \[reportOpen\]\)/);
});
