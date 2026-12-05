import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('support polling does not overlap or update state after effect cleanup', async () => {
  const source = await readFile(
    path.join(root, 'src/features/support/useSupportActions.js'),
    'utf8',
  );

  assert.match(source, /let active = true;\s+let busy = false;/);
  assert.match(source, /if \(!active \|\| busy\) return;/);
  assert.match(source, /const timer = window\.setInterval\(checkSupportUnread, 30000\)/);
  assert.match(source, /return \(\) => \{\s+active = false;\s+window\.clearInterval\(timer\);\s+\};/);
  assert.match(source, /const tickets = await api\('support_list'\)|let tickets = await api\('support_list'\)/);
  assert.match(source, /if \(!active\) return;\s+setSupportTickets\(tickets\)/);
  assert.match(source, /if \(!active\) return;\s+setSupportAdminTickets\(staffTickets\)/);
});
