import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('account profile is returned without waiting for optional support and edit-history requests', async () => {
  const source = await readFile(
    path.join(root, 'src/features/app/useAppDataLoaders.js'),
    'utf8',
  );
  const loadMeSource = source.split('  const loadAdmin =')[0];

  assert.match(loadMeSource, /const loadMeRequestIdRef = useRef\(0\)/);
  assert.match(loadMeSource, /const editsRequest = api\('my_edits'\)[\s\S]*?\.catch\(/);
  assert.match(loadMeSource, /const ticketsRequest = api\('support_list'\)[\s\S]*?\.catch\(/);
  assert.match(loadMeSource, /const profile = await api\('me'\);[\s\S]*?setMe\(/);
  assert.match(loadMeSource, /requestId !== loadMeRequestIdRef\.current/);
  assert.match(loadMeSource, /let hasResolvedEdits = false/);
  assert.match(loadMeSource, /hasResolvedEdits\s*\?\s*resolvedEdits[\s\S]*?current\?\.community_edits/);
  assert.ok(
    loadMeSource.indexOf("const profile = await api('me')") <
    loadMeSource.indexOf('void Promise.all([editsRequest, ticketsRequest])'),
    'optional requests must not be awaited before returning the profile',
  );
  assert.doesNotMatch(loadMeSource, /await Promise\.all/);
});

test('admin workspace data requests fail independently instead of blocking each other', async () => {
  const source = await readFile(
    path.join(root, 'src/features/app/useAppDataLoaders.js'),
    'utf8',
  );

  assert.match(source, /const \[queueResult, statsResult, supportResult\] = await Promise\.allSettled/);
  assert.match(source, /if \(queueResult\.status === 'fulfilled'\)[\s\S]*?setQueue/);
  assert.match(source, /if \(statsResult\.status === 'fulfilled'\)[\s\S]*?setStats/);
  assert.match(source, /if \(supportResult\.status === 'fulfilled'\)[\s\S]*?setSupportAdminTickets/);
});
