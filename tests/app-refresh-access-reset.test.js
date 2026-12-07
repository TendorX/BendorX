import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('app refresh clears stale profile data when Telegram access or subscription is unavailable', async () => {
  const refresh = await readFile(
    path.join(root, 'src/features/app/useAppRefresh.js'),
    'utf8',
  );
  const runtime = await readFile(
    path.join(root, 'src/features/app/useAppDataRuntime.js'),
    'utf8',
  );

  assert.match(refresh, /if \(!initData\)\s*\{[\s\S]*?setMe\(null\);[\s\S]*?return;/);
  assert.match(refresh, /if \(!access\?\.subscribed\)\s*\{[\s\S]*?setMe\(null\);[\s\S]*?return;/);
  assert.match(refresh, /\}, \[[\s\S]*?setMe,[\s\S]*?\]\);/);
  assert.match(runtime, /useAppRefresh\(\{[\s\S]*?setMe: coreState\.setMe,/);
});
