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


test('a superseded refresh cannot overwrite state or clear loading for the active refresh', async () => {
  const source = await readFile(
    path.join(root, 'src/features/app/useAppRefresh.js'),
    'utf8',
  );

  assert.match(source, /const activeRequestRef = useRef\(null\)/);
  assert.match(source, /activeRequestRef\.current = request/);
  assert.match(source, /const isCurrentRequest = \(\) => activeRequestRef\.current === request/);
  assert.match(source, /if \(!isCurrentRequest\(\)\) return;/);
  assert.match(source, /if \(isCurrentRequest\(\)\)\s*\{[\s\S]*?setLoading\(false\);[\s\S]*?setRefreshing\(false\);[\s\S]*?activeRequestRef\.current = null;/);
});

test('a timed-out refresh does not apply a late subscription response', async () => {
  const source = await readFile(
    path.join(root, 'src/features/app/useAppRefresh.js'),
    'utf8',
  );

  assert.match(source, /await api\('check_subscription'\);[\s\S]*?if \(!isCurrentRequest\(\)\) return;[\s\S]*?setSubscription/);
  assert.match(source, /window\.setTimeout\(\(\) => \{\s*reject\(new Error/);
});
