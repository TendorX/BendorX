import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('moderation locks the actor profile while checking staff authorization', async () => {
  const migration = await readFile(
    path.join(root, 'supabase/migrations/20261201180000_guard_moderation_pending_status.sql'),
    'utf8',
  );

  assert.match(
    migration,
    /select p\.tid into v_actor_tid[\s\S]*p\.role in \('master_admin', 'admin', 'moderator'\)[\s\S]*not p\.banned[\s\S]*for update/i,
  );
  assert.match(migration, /if not found then[\s\S]*using errcode = 'TX403'/i);
  assert.match(migration, /where id = p_id[\s\S]*and status = 'pending'[\s\S]*and deleted_at is null/i);
});
