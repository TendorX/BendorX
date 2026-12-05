import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('support create, replies and status changes reject duplicate in-flight requests', async () => {
  const source = await readFile(path.join(root, 'src/features/support/useSupportActions.js'), 'utf8');
  assert.ok(source.includes('const createTicketInFlightRef = useRef(false)'));
  assert.ok(source.includes('createTicketInFlightRef.current = true'));
  assert.ok(source.includes('createTicketInFlightRef.current = false'));
  assert.ok(source.includes('const userReplyRequestsRef = useRef(new Set())'));
  assert.ok(source.includes('userReplyRequestsRef.current.has(ticketId)'));
  assert.ok(source.includes('userReplyRequestsRef.current.delete(ticketId)'));
  assert.ok(source.includes('const adminReplyRequestsRef = useRef(new Set())'));
  assert.ok(source.includes('adminReplyRequestsRef.current.has(ticketId)'));
  assert.ok(source.includes('adminReplyRequestsRef.current.delete(ticketId)'));
  assert.ok(source.includes('const adminStatusRequestsRef = useRef(new Set())'));
  assert.ok(source.includes('adminStatusRequestsRef.current.has(requestKey)'));
  assert.ok(source.includes('adminStatusRequestsRef.current.delete(requestKey)'));
});

test('support status changes serialize conflicting actions for the same ticket', async () => {
  const source = await readFile(path.join(root, 'src/features/support/useSupportActions.js'), 'utf8');
  assert.ok(source.includes('const requestKey = Number(ticketId);'));
  assert.ok(!source.includes('const requestKey = `${Number(ticketId)}:${status}`;'));
});

test('opening a support ticket calculates unread badges from the latest ticket state', async () => {
  const source = await readFile(path.join(root, 'src/features/support/useSupportActions.js'), 'utf8');
  assert.ok(source.includes('const supportTicketsRef = useRef(supportTickets)'));
  assert.ok(source.includes('const supportAdminTicketsRef = useRef(supportAdminTickets)'));
  assert.ok(source.includes('supportTicketsRef.current = supportTickets'));
  assert.ok(source.includes('supportAdminTicketsRef.current = supportAdminTickets'));
  assert.ok(source.includes('setSupportUnread(supportTicketsRef.current.some'));
  assert.ok(source.includes('setSupportAdminUnread(supportAdminTicketsRef.current.some'));
  assert.ok(!source.includes('setSupportUnread(supportTickets.some'));
  assert.ok(!source.includes('setSupportAdminUnread(supportAdminTickets.some'));
});

test('support ticket state is destructured before refs read it during hook initialization', async () => {
  const source = await readFile(path.join(root, 'src/features/support/useSupportActions.js'), 'utf8');
  const stateDestructuringIndex = source.indexOf('} = state;');
  const userTicketsRefIndex = source.indexOf('const supportTicketsRef = useRef(supportTickets);');
  const adminTicketsRefIndex = source.indexOf('const supportAdminTicketsRef = useRef(supportAdminTickets);');

  assert.notEqual(stateDestructuringIndex, -1);
  assert.notEqual(userTicketsRefIndex, -1);
  assert.notEqual(adminTicketsRefIndex, -1);
  assert.ok(stateDestructuringIndex < userTicketsRefIndex);
  assert.ok(userTicketsRefIndex < adminTicketsRefIndex);
});
