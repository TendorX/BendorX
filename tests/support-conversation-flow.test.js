import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { getSupportUserReplyTransition } from '../supabase/functions/api/supportConversationFlow.js';

const apiPath = new URL('../supabase/functions/api/index.ts', import.meta.url);

test('new user messages do not restart an already-open or actively handled ticket', () => {
  assert.deepEqual(getSupportUserReplyTransition('open'), {
    nextStatus: 'open',
    shouldNotifyStaff: false,
  });
  assert.deepEqual(getSupportUserReplyTransition('in_progress'), {
    nextStatus: 'in_progress',
    shouldNotifyStaff: false,
  });
});

test('a user reply after a staff response reopens the same ticket and alerts moderators once', () => {
  assert.deepEqual(getSupportUserReplyTransition('waiting_user'), {
    nextStatus: 'open',
    shouldNotifyStaff: true,
  });
});

test('a user reply reopens a resolved or closed ticket', () => {
  for (const status of ['resolved', 'closed']) {
    assert.deepEqual(getSupportUserReplyTransition(status), {
      nextStatus: 'open',
      shouldNotifyStaff: true,
    });
  }
});

test('support_reply sends a moderation report only after a real ticket-state transition', async () => {
  const api = await readFile(apiPath, 'utf8');
  const start = api.indexOf('case "support_reply":');
  const end = api.indexOf('case "support_admin_list":', start);
  assert.ok(start >= 0 && end > start, 'support reply API case must exist');
  const replyCase = api.slice(start, end);

  assert.match(replyCase, /select\("id,status,updated_at"\)/);
  assert.match(replyCase, /getSupportUserReplyTransition\(currentTicket\.status\)/);
  assert.match(replyCase, /\.eq\("status", currentTicket\.status\)/);
  assert.match(replyCase, /\.eq\("updated_at", currentTicket\.updated_at\)/);
  assert.match(replyCase, /if \(shouldNotifyStaff\) \{[\s\S]*?sendAdminReport\("support_user_reply"/);
  assert.match(replyCase, /Это продолжение переписки, не новое обращение\./);
  assert.ok(replyCase.includes(String.raw\`.join("\n")\`), "report lines must be joined with newline characters");
  assert.ok(!replyCase.includes(String.raw\`.join("\\n")\`), "report must not contain literal backslash-n separators");
  assert.doesNotMatch(replyCase, /const nextStatus = \["resolved", "closed"\]/);
});

test('creating a support ticket still sends the one initial moderation notification', async () => {
  const api = await readFile(apiPath, 'utf8');
  const start = api.indexOf('case "support_create":');
  const end = api.indexOf('case "support_reply":', start);
  assert.ok(start >= 0 && end > start, 'support create API case must exist');
  const createCase = api.slice(start, end);

  assert.match(createCase, /\.from\("support_tickets"\)\s*\.insert/);
  assert.match(createCase, /\.from\("support_messages"\)\s*\.insert/);
  assert.match(createCase, /sendAdminReport\("support_ticket_created"/);
  assert.match(createCase, /Обращение №/);
});
