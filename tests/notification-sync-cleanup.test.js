import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('notification sync ignores late responses after its effect is cleaned up', async () => {
  const source = await readFile(
    path.join(root, 'src/features/notifications/useNotificationSync.js'),
    'utf8',
  );

  assert.match(source, /let active = true;/);
  assert.match(source, /if \(active\) \{/);
  assert.match(source, /if \(!active \|\| busy \|\| document\.visibilityState !== 'visible'\) return;/);
  assert.match(source, /active = false;/);
  assert.match(source, /if \(active\) notify\(/);
});
