import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('delete-all notifications rejects duplicate in-flight requests', async () => {
  const source = await readFile(path.join(root, 'src/features/notifications/useNotificationActions.js'), 'utf8');
  assert.match(source, /const deleteNotesInFlightRef = useRef\(false\)/);
  assert.match(source, /deleteNotesInFlightRef\.current \|\| !window\.confirm/);
  assert.match(source, /deleteNotesInFlightRef\.current = true/);
  assert.match(source, /deleteNotesInFlightRef\.current = false/);
});
