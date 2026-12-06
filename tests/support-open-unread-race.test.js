import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('opening a support ticket preserves unread messages that arrive after mark-read', async () => {
  const source = await readFile(path.join(root, 'src/features/support/useSupportActions.js'), 'utf8');

  assert.match(source, /await api\('support_mark_read'[\s\S]*?const tickets = await api\('support_list', \{ ticket_id: ticketId \}\)/);
  assert.match(source, /await api\('support_admin_mark_read'[\s\S]*?const tickets = await api\('support_admin_list', \{ ticket_id: ticketId \}\)/);
  assert.match(source, /const updatedTicket = detail;/);
  assert.doesNotMatch(source, /markedRead\s*\?\s*\{\s*\.\.\.detail,\s*unread_for_(user|staff):\s*false/);
});
