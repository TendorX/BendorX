import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('notification deletion is isolated in its feature hook and wired into App', async () => {
  const [actions, app] = await Promise.all([
    read('../src/features/notifications/useNotificationActions.js'),
    read('../src/App.jsx'),
  ]);

  assert.match(actions, /useRef/);
  assert.match(actions, /deleteNotesInFlightRef\.current/);
  assert.match(actions, /window\.confirm\('Удалить все уведомления\?'\)/);
  assert.match(actions, /api\('notes_delete_all'\)/);
  assert.match(actions, /await loadMe\(\)/);
  assert.match(actions, /setNotesDeleting\(true\)/);
  assert.match(actions, /finally\s*\{[\s\S]*deleteNotesInFlightRef\.current = false;[\s\S]*setNotesDeleting\(false\)/);
  assert.match(app, /useNotificationActions/);
  assert.match(app, /deleteAllNotes/);
  assert.doesNotMatch(app, /const deleteAllNotes = async/);
});

test('notification deletion preserves success and error messages', async () => {
  const actions = await read('../src/features/notifications/useNotificationActions.js');

  assert.match(actions, /Удалено уведомлений: \$\{count\}/);
  assert.match(actions, /Уведомлений нет\./);
  assert.match(actions, /Не удалось удалить уведомления\./);
});
