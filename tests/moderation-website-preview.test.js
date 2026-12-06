import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('moderation edit comparison shows current and proposed website URLs safely', async () => {
  const modal = await readFile(path.join(root, 'src/features/moderation/ModerationModals.jsx'), 'utf8');
  assert.match(modal, /Object\\.prototype\\.hasOwnProperty\\.call\\(selectedQueueItem\\.proposed, ['"]website_url['"]\\)/);
  assert.match(modal, /proposedWebsiteUrl/);
  assert.match(modal, /:\\s*selectedQueueItem\\?\\.current\\?\\.website_url/);
  assert.match(modal, /target="_blank" rel="noopener noreferrer"/);
});

test('edit queue RPC includes the current website URL in its comparison payload', async () => {
  const migration = await readFile(
    path.join(root, 'supabase/migrations/20261206170000_include_website_url_in_edit_queue.sql'),
    'utf8',
  );
  assert.match(migration, /'website_url', c\.website_url/);
});
