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
  assert.match(source, /if \(!page \|\| page.length < 1000\) break/);
});

test('support list handlers scope message history to a requested ticket', async () => {
  const userSource = await readFile(path.join(root, 'supabase/functions/api/handlers/support-user.ts'), 'utf8');
  const adminSource = await readFile(path.join(root, 'supabase/functions/api/handlers/support-admin.ts'), 'utf8');
  assert.match(userSource, /const requestedTicketId = body\.ticket_id \? positiveInteger\(body\.ticket_id\) : null;/);
  assert.match(userSource, /if \(requestedTicketId\) ticketQuery = ticketQuery\.eq\("id", requestedTicketId\);/);
  assert.match(userSource, /limit\(requestedTicketId \? 1 : 50\)/);
  assert.match(adminSource, /const requestedTicketId = body\.ticket_id \? positiveInteger\(body\.ticket_id\) : null;/);
  assert.match(adminSource, /if \(requestedTicketId\) ticketQuery = ticketQuery\.eq\("id", requestedTicketId\);/);
  assert.match(adminSource, /limit\(requestedTicketId \? 1 : 100\)/);
});


test('user support list loads only ticket summaries; full history is fetched for one opened ticket', async () => {
  const source = await readFile(path.join(root, 'supabase/functions/api/handlers/support-user.ts'), 'utf8');
  assert.match(source, /if \(!requestedTicketId\) \{[\s\S]*?rpc\("tx_support_user_unread"/);
  assert.match(source, /messages: \[\]/);
  assert.match(source, /if \(!requestedTicketId\) \{[\s\S]*?break;[\s\S]*?\.range\(offset, offset \+ 999\)/);
});

test('staff support list loads only ticket summaries; full history is fetched for one opened ticket', async () => {
  const source = await readFile(path.join(root, 'supabase/functions/api/handlers/support-admin.ts'), 'utf8');
  assert.match(source, /if \(!requestedTicketId\) \{[\s\S]*?rpc\("tx_support_staff_unread"/);
  assert.match(source, /messages: \[\]/);
  assert.match(source, /if \(!requestedTicketId\) \{[\s\S]*?break;[\s\S]*?\.range\(offset, offset \+ 999\)/);
});

test('user support ticket list uses the same stable ordering as unread summaries', async () => {
  const source = await readFile(path.join(root, 'supabase/functions/api/handlers/support-user.ts'), 'utf8');
  assert.match(source, /\\.order\\("updated_at", \\{ ascending: false \\}\\)\\s*\\.order\\("id", \\{ ascending: false \\}\\)\\.limit\\(requestedTicketId \\? 1 : 50\\)/);
});

test('staff support ticket list uses the same stable ordering as unread summaries', async () => {
  const source = await readFile(path.join(root, 'supabase/functions/api/handlers/support-admin.ts'), 'utf8');
  assert.match(source, /\\.order\\("updated_at", \\{ ascending: false \\}\\)\\s*\\.order\\("id", \\{ ascending: false \\}\\)\\.limit\\(requestedTicketId \\? 1 : 100\\)/);
});
