import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('community edit changed fields are calculated from the locked database snapshot', async () => {
  const migration = await readFile(
    path.join(root, 'supabase/migrations/20261201233100_atomic_community_edit_submission_report.sql'),
    'utf8',
  );
  const handler = await readFile(
    path.join(root, 'supabase/functions/api/handlers/community-submission-edits.ts'),
    'utf8',
  );

  assert.match(migration, /from public\.profiles[\s\S]*?for update[\s\S]*?Аккаунт ограничен/);
  assert.match(migration, /from public\.communities[\s\S]*?for update/);
  assert.match(migration, /v_changed_fields := array_append\(v_changed_fields, 'название'\)/);
  assert.match(migration, /v_changed_fields := array_append\(v_changed_fields, 'описание'\)/);
  assert.match(migration, /v_changed_fields := array_append\(v_changed_fields, 'тип сообщества'\)/);
  assert.match(migration, /v_changed_fields := array_append\(v_changed_fields, 'категории'\)/);
  assert.match(migration, /v_changed_fields := array_append\(v_changed_fields, 'аватар'\)/);
  assert.match(migration, /v_changed_fields := array_append\(v_changed_fields, 'ссылка на сайт'\)/);
  assert.match(migration, /'changed_fields', to_jsonb\(v_changed_fields\)/);
  assert.match(migration, /create or replace function public\.tx_submit_community_edit\([\s\S]*?returns bigint[\s\S]*?tx_submit_community_edit_with_changes/);
  assert.match(handler, /rpc\("tx_submit_community_edit_with_changes"/);
  assert.match(handler, /submission\.changed_fields/);
  assert.doesNotMatch(handler, /const changedFields: string\[\] = \[\]/);
});
