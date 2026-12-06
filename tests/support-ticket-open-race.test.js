import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('opening support tickets ignores stale user and admin responses', async () => {
  const source = await readFile(path.join(root, 'src/features/support/useSupportActions.js'), 'utf8');
  assert.match(source, /const openUserTicketRequestIdRef = useRef\(0\)/);
  assert.match(source, /const requestId = \+\+openUserTicketRequestIdRef\.current/);
  assert.match(source, /requestId !== openUserTicketRequestIdRef\.current/);
  assert.match(source, /const openAdminTicketRequestIdRef = useRef\(0\)/);
  assert.match(source, /const requestId = \+\+openAdminTicketRequestIdRef\.current/);
  assert.match(source, /requestId !== openAdminTicketRequestIdRef\.current/);
});

test('opening a user ticket fetches its full conversation before selecting it', async () => {
  const source = await readFile(path.join(root, 'src/features/support/useSupportActions.js'), 'utf8');
  assert.match(source, /api\('support_list', \{ ticket_id: ticketId \}\)/);
  assert.match(source, /const detail = tickets\[0\]/);
  assert.match(source, /setSupportSelectedTicketId\(Number\(ticketId\)\)/);
});

test('opening an admin ticket fetches its full conversation before selecting it', async () => {
  const source = await readFile(path.join(root, 'src/features/support/useSupportActions.js'), 'utf8');
  assert.match(source, /api\('support_admin_list', \{ ticket_id: ticketId \}\)/);
  assert.match(source, /const detail = tickets\[0\]/);
  assert.match(source, /setSupportAdminSelectedId\(Number\(ticketId\)\)/);
});

test('creating a support ticket opens its full conversation after refreshing the summary list', async () => {
  const source = await readFile(path.join(root, 'src/features/support/useSupportActions.js'), 'utf8');
  assert.match(source, /await loadSupportTickets\(\);\s*await openSupportTicket\(created\.id\)/);
});

test('sending a support reply restores the selected full conversation after refreshing summaries', async () => {
  const source = await readFile(path.join(root, 'src/features/support/useSupportActions.js'), 'utf8');
  assert.match(source, /const refreshed = await api\('support_list', \{ ticket_id: supportSelectedTicketId \}\)/);
  assert.match(source, /const refreshed = await api\('support_admin_list', \{ ticket_id: supportAdminSelectedId \}\)/);
});
