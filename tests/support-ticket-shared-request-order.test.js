import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('profile and support screen share one request sequence for support tickets', async () => {
  const source = await readFile(
    path.join(root, 'src/features/app/useAppDataLoaders.js'),
    'utf8',
  );

  assert.match(source, /const supportRequestId = \+\+supportTicketsRequestIdRef\.current/);
  assert.match(source, /if \(supportRequestId !== supportTicketsRequestIdRef\.current\) return;/);
  assert.match(source, /const requestId = \+\+supportTicketsRequestIdRef\.current/);
  assert.match(source, /if \(requestId !== supportTicketsRequestIdRef\.current\) return;/);
});

test('losing the Telegram session invalidates pending support tickets and clears user support state', async () => {
  const source = await readFile(
    path.join(root, 'src/features/app/useAppDataLoaders.js'),
    'utf8',
  );

  assert.match(source, /if \(!initData\) \{[\s\S]*?supportTicketsRequestIdRef\.current \+= 1;[\s\S]*?setSupportTickets\(\[\]\);[\s\S]*?setSupportUnread\(false\);[\s\S]*?return;/);
});
