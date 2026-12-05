import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('user support history paginates messages beyond the PostgREST row limit', async () => {
  const source = await readFile(path.join(root, 'supabase/functions/api/handlers/support-user.ts'), 'utf8');
  assert.match(source, /for \(let offset = 0; ; offset \+= 1000\)/);
  assert.match(source, /\.range\(offset, offset \+ 999\)/);
  assert.match(source, /\.order\("created_at", \{ ascending: true \}\)\s*\.order\("id", \{ ascending: true \}\)/);
  assert.match(source, /messages\.push\(\.\.\.\(page \?\? \[\]\)\)/);
  assert.match(source, /if \(!page \|\| page\.length < 1000\) break/);
});

test('staff support queue paginates messages beyond the PostgREST row limit', async () => {
  const source = await readFile(path.join(root, 'supabase/functions/api/handlers/support-admin.ts'), 'utf8');
  assert.match(source, /for \(let offset = 0; ; offset \+= 1000\)/);
  assert.match(source, /\.range\(offset, offset \+ 999\)/);
  assert.match(source, /\.order\("created_at", \{ ascending: true \}\)\s*\.order\("id", \{ ascending: true \}\)/);
  assert.match(source, /messages\.push\(\.\.\.\(page \?\? \[\]\)\)/);
  assert.match(source, /if \(!page \|\| page\.length < 1000\) break/);
});
