import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('support create, replies and status changes reject duplicate in-flight requests', async () => {
  const source = await readFile(path.join(root, 'src/features/support/useSupportActions.js'), 'utf8');
  assert.match(source, /const createTicketInFlightRef = useRef\\(false\\)/);
  assert.match(source, /createTicketInFlightRef\\.current = true/);
  assert.match(source, /createTicketInFlightRef\\.current = false/);
  assert.match(source, /const userReplyRequestsRef = useRef\\(new Set\\(\\)\\)/);
  assert.match(source, /userReplyRequestsRef\\.current\\.has\\(ticketId\\)/);
  assert.match(source, /userReplyRequestsRef\\.current\\.delete\\(ticketId\\)/);
  assert.match(source, /const adminReplyRequestsRef = useRef\\(new Set\\(\\)\\)/);
  assert.match(source, /adminReplyRequestsRef\\.current\\.has\\(ticketId\\)/);
  assert.match(source, /adminReplyRequestsRef\\.current\\.delete\\(ticketId\\)/);
  assert.match(source, /const adminStatusRequestsRef = useRef\\(new Set\\(\\)\\)/);
  assert.match(source, /adminStatusRequestsRef\\.current\\.has\\(requestKey\\)/);
  assert.match(source, /adminStatusRequestsRef\\.current\\.delete\\(requestKey\\)/);
});

test('support status changes serialize conflicting actions for the same ticket', async () => {
  const source = await readFile(path.join(root, 'src/features/support/useSupportActions.js'), 'utf8');
  assert.match(source, /const requestKey = Number\\(ticketId\\);/);
  assert.doesNotMatch(source, /const requestKey = `\\$\\{Number\\(ticketId\\)\\}:\\$\\{status\\}`/);
});

test('opening a support ticket calculates unread badges from the latest ticket state', async () => {
  const source = await readFile(path.join(root, 'src/features/support/useSupportActions.js'), 'utf8');
  assert.match(source, /const supportTicketsRef = useRef\\(supportTickets\\)/);
  assert.match(source, /const supportAdminTicketsRef = useRef\\(supportAdminTickets\\)/);
  assert.match(source, /supportTicketsRef\\.current = supportTickets/);
  assert.match(source, /supportAdminTicketsRef\\.current = supportAdminTickets/);
  assert.match(source, /setSupportUnread\\(supportTicketsRef\\.current\\.some/);
  assert.match(source, /setSupportAdminUnread\\(supportAdminTicketsRef\\.current\\.some/);
  assert.doesNotMatch(source, /setSupportUnread\\(supportTickets\\.some/);
  assert.doesNotMatch(source, /setSupportAdminUnread\\(supportAdminTickets\\.some/);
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
