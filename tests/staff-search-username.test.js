import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('staff username search treats Telegram underscores as literal characters', async () => {
  const handler = await readFile(
    path.join(root, 'supabase/functions/api/handlers/staff.ts'),
    'utf8',
  );

  assert.match(handler, /needle\.replace\(\/\[_%\\\\\]\/g, \(character\) => "\\\\" \+ character\)/);
  assert.match(handler, /lookup\.ilike\("username", needle\.replace/);
});
