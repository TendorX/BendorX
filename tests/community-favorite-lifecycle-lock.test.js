import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('favorite toggles serialize with account bans and community lifecycle changes', async () => {
  const migration = await readFile(
    path.join(root, 'supabase/migrations/20261202010000_serialize_favorite_lifecycle.sql'),
    'utf8',
  );

  const favorite = migration.slice(
    migration.indexOf('CREATE OR REPLACE FUNCTION public.tx_fav('),
    migration.indexOf('COMMIT;'),
  );

  assert.ok(favorite.length > 0, 'tx_fav definition must exist');
  assert.match(favorite, /from public\.profiles p[\s\S]*?and not p\.banned[\s\S]*?for update/i);
  assert.match(favorite, /if not found then[\s\S]*?using errcode = 'TX001'/i);
  assert.match(favorite, /from public\.communities c[\s\S]*?status = 'approved'[\s\S]*?deleted_at is null[\s\S]*?for update/i);
  assert.match(favorite, /if not found then[\s\S]*?using errcode = 'TX002'/i);
  assert.ok(
    favorite.toLowerCase().indexOf('from public.profiles p') < favorite.toLowerCase().indexOf('from public.communities c'),
    'tx_fav must lock the profile before the community',
  );
  assert.match(favorite, /delete from public\.favorites[\s\S]*?if found then[\s\S]*?return false/i);
  assert.match(favorite, /insert into public\.favorites[\s\S]*?on conflict \(community_id, tid\) do nothing/i);
  assert.match(favorite, /security definer/i);
  assert.match(favorite, /set search_path = ''/i);
});
