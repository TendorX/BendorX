import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('admin community edits cannot overwrite a pending owner revision snapshot', async () => {
  const migration = await readFile(
    path.join(root, 'supabase/migrations/20261205113000_prevent_admin_edit_during_pending_owner_revision.sql'),
    'utf8',
  );

  const communityLock = migration.indexOf('from public.communities');
  const pendingGuard = migration.indexOf('from public.community_edit_revisions r');
  const communityUpdate = migration.indexOf('update public.communities');
  assert.ok(communityLock >= 0 && communityLock < pendingGuard && pendingGuard < communityUpdate);
  assert.match(migration, /r\.community_id = v_community\.id[\s\S]*r\.status = 'pending'/);
  assert.match(migration, /using errcode = 'TX409'/);
  assert.match(migration, /По сообществу уже есть ожидающая заявка на редактирование/);
  assert.match(migration, /p_kind not in \('channel', 'group', 'supergroup', 'bot'\)/);
});
