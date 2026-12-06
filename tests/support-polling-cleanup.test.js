import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('support polling pauses in background and resumes immediately without overlapping requests', async () => {
  const source = await readFile(
    path.join(root, 'src/features/support/useSupportActions.js'),
    'utf8',
  );

  assert.match(source, /let active = true;\s+let busy = false;/);
  assert.match(source, /if \(!active \|\| busy \|\| document\.visibilityState !== 'visible'\) return;/);
  assert.match(source, /const timer = window\.setInterval\(checkSupportUnread, 30000\)/);
  assert.match(source, /const onVisible = \(\) => \{\s+if \(document\.visibilityState === 'visible'\) checkSupportUnread\(\);\s+\};/);
  assert.match(source, /window\.addEventListener\('focus', onVisible\)/);
  assert.match(source, /document\.addEventListener\('visibilitychange', onVisible\)/);
  assert.match(source, /return \(\) => \{\s+active = false;\s+window\.clearInterval\(timer\);\s+window\.removeEventListener\('focus', onVisible\);\s+document\.removeEventListener\('visibilitychange', onVisible\);\s+\};/);
  assert.match(source, /if \(supportSelectedTicketId\) \{\s+const tickets = await api\('support_list', \{ ticket_id: supportSelectedTicketId \}\)/);
  assert.match(source, /setSupportTickets\(current => current\.map\(ticket =>\s+Number\(ticket\.id\) === Number\(supportSelectedTicketId\) && updatedTicket \? updatedTicket : ticket\s+\)\);/);
  assert.match(source, /const otherUnread = supportTicketsRef\.current\.some/);
  assert.match(source, /const unreadRows = await api\('support_unread'\) \|\| \[\]/);
  assert.match(source, /setSupportTickets\(current => current\.map\(ticket => \(\{/);
  assert.match(source, /if \(supportAdminSelectedId\) \{\s+const staffTickets = await api\('support_admin_list', \{ ticket_id: supportAdminSelectedId \}\)/);
  assert.match(source, /setSupportAdminTickets\(current => current\.map\(ticket =>\s+Number\(ticket\.id\) === Number\(supportAdminSelectedId\) && updatedTicket \? updatedTicket : ticket\s+\)\);/);
  assert.match(source, /const otherUnread = supportAdminTicketsRef\.current\.some/);
  assert.match(source, /const unreadRows = await api\('support_admin_unread'\) \|\| \[\]/);
  assert.match(source, /setSupportAdminTickets\(current => current\.map\(ticket => \(\{/);
  assert.match(source, /setSupportUnread\(unreadRows\.some\(row => row\.unread\)\)/);
  assert.match(source, /setSupportAdminUnread\(unreadRows\.some\(row => row\.unread\)\)/);
});
