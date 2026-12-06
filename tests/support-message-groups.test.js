import assert from 'node:assert/strict';
import test from 'node:test';
import { groupSupportMessages } from '../supabase/functions/api/handlers/support-message-groups.js';

test('groups messages by ticket and preserves chronological order', () => {
  const first = { id: 1, ticket_id: 10, sender_role: 'user' };
  const second = { id: 2, ticket_id: 20, sender_role: 'staff' };
  const third = { id: 3, ticket_id: 10, sender_role: 'staff' };
  const fourth = { id: 4, ticket_id: 10, sender_role: 'staff' };

  const result = groupSupportMessages([first, second, third, fourth], 'staff');

  assert.deepEqual(result.messagesByTicket.get(10), [first, third, fourth]);
  assert.deepEqual(result.messagesByTicket.get(20), [second]);
  assert.equal(result.lastMessageByTicket.get(10), fourth);
  assert.equal(result.lastMessageByTicket.get(20), second);
});

test('returns empty maps for an empty message list', () => {
  const result = groupSupportMessages([], 'user');
  assert.equal(result.messagesByTicket.size, 0);
  assert.equal(result.lastMessageByTicket.size, 0);
});

test('tracks the last message from the requested sender role only', () => {
  const messages = [
    { id: 1, ticket_id: 7, sender_role: 'user' },
    { id: 2, ticket_id: 7, sender_role: 'staff' },
    { id: 3, ticket_id: 7, sender_role: 'user' },
  ];
  assert.equal(groupSupportMessages(messages, 'user').lastMessageByTicket.get(7), messages[2]);
  assert.equal(groupSupportMessages(messages, 'staff').lastMessageByTicket.get(7), messages[1]);
});
