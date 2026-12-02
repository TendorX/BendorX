import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('a content loading failure does not revoke already verified Telegram access', async () => {
  const source = await readFile(
    path.join(root, 'src/features/app/useAppRefresh.js'),
    'utf8',
  );

  assert.match(source, /let accessVerified = false/);
  assert.match(source, /setSubscription\(access \|\| \{ subscribed: false \}\);[\s\S]*?accessVerified = true/);
  assert.match(source, /if \(!accessVerified\)\s*\{\s*setSubscription\(\{ subscribed: false, reason: 'error' \}\);/);
  assert.match(source, /await loadPromotions\(\)\.catch/);
});

test('refresh still clears the profile when Telegram initData or subscription is absent', async () => {
  const source = await readFile(
    path.join(root, 'src/features/app/useAppRefresh.js'),
    'utf8',
  );

  assert.match(source, /if \(!initData\)\s*\{[\s\S]*?setMe\(null\);[\s\S]*?return;/);
  assert.match(source, /if \(!access\?\.subscribed\)\s*\{\s*setMe\(null\);[\s\S]*?return;/);
});
