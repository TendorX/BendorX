import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('community report table revokes RLS-bypassing client privileges and fixes postgres defaults', async () => {
  const migration = await readFile(
    path.join(root, 'supabase/migrations/20261201090100_revoke_excess_community_report_privileges.sql'),
    'utf8',
  );

  assert.match(
    migration,
    /revoke\s+truncate,\s*references,\s*trigger,\s*maintain\s+on table public\.community_reports\s+from anon, authenticated/i,
  );
  assert.match(
    migration,
    /alter default privileges for role postgres in schema public\s+revoke truncate, references, trigger, maintain on tables\s+from anon, authenticated/i,
  );
  assert.match(migration, /begin;/i);
  assert.match(migration, /commit;/i);
});
