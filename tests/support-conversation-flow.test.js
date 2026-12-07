import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  shouldNotifySupportCounterpart,
  SUPPORT_NOTIFICATION_QUIET_PERIOD_MS,
} from '../supabase/functions/api/supportConversationFlow.js';

const apiPath = new URL('../supabase/functions/api/index.ts', import.meta.url);
const apiText = () => readFile(apiPath, 'utf8');

test('support notifications use a five-minute quiet period', () => {
  const now = Date.parse('2026-12-07T12:05:00.000Z');
  assert.equal(SUPPORT_NOTIFICATION_QUIET_PERIOD_MS, 5 * 60 * 1000);
  assert.equal(shouldNotifySupportCounterpart('2026-12-07T12:00:01.000Z', now), false);
  assert.equal(shouldNotifySupportCounterpart('2026-12-07T12:00:00.000Z', now), true);
  assert.equal(shouldNotifySupportCounterpart(null, now), true);
});

test('user replies notify moderators only after a quiet period and an atomic activity claim', async () => {
  const api = await apiText();
  const start = api.indexOf('case "support_reply":');
  const end = api.indexOf('case "support_admin_list":', start);
  assert.ok(start >= 0 && end > start, 'support reply API case must exist');
  const replyCase = api.slice(start, end);

  assert.match(replyCase, /select\("created_at"\)[\s\S]*?order\("created_at", \{ ascending: false \}\)/);
  assert.match(replyCase, /shouldNotifySupportCounterpart\(lastMessage\?\.created_at\)/);
  assert.match(replyCase, /\.eq\("updated_at", ticket\.updated_at\)/);
  assert.match(replyCase, /Boolean\(activityClaim\) && shouldNotifyAfterPause/);
  assert.match(replyCase, /sendAdminReport\("support_user_reply"/);
  assert.match(replyCase, /Это продолжение переписки, не новое обращение\./);
  assert.doesNotMatch(replyCase, /status:\s*"waiting_user"/);
});

test('staff replies notify the user through the existing notification center only after a quiet period', async () => {
  const api = await apiText();
  const start = api.indexOf('case "support_admin_reply":');
  const end = api.indexOf('case "support_mark_read":', start);
  assert.ok(start >= 0 && end > start, 'support admin reply API case must exist');
  const replyCase = api.slice(start, end);

  assert.match(replyCase, /shouldNotifySupportCounterpart\(lastMessage\?\.created_at\)/);
  assert.match(replyCase, /Boolean\(activityClaim\) && shouldNotifyAfterPause/);
  assert.match(replyCase, /db\.from\("notifications"\)\.insert/);
  assert.match(replyCase, /title:\s*"Ответ техподдержки"/);
  assert.doesNotMatch(replyCase, /status:\s*"waiting_user"/);
});

test('staff can reply only after a ticket is taken into work, and access is shared across staff', async () => {
  const api = await apiText();
  const start = api.indexOf('case "support_admin_reply":');
  const end = api.indexOf('case "support_mark_read":', start);
  assert.ok(start >= 0 && end > start, 'support admin reply API case must exist');
  const replyCase = api.slice(start, end);
  assert.match(replyCase, /ticket\.status !== "in_progress"/);
  assert.match(replyCase, /Сначала нажми «В работу», чтобы ответить пользователю/);
  assert.match(replyCase, /\["master_admin", "admin", "moderator"\]\.includes\(actor\.role\)/);

  const modal = await readFile(new URL('../src/components/SupportAdminModal.jsx', import.meta.url), 'utf8');
  assert.match(modal, /ticket\.status === 'in_progress'/);
  assert.match(modal, /отвечать могут все сотрудники поддержки/);
  assert.match(modal, /ticket\.status !== 'in_progress'/);
});

test('taking a support ticket into work keeps its conversation open; resolving it closes it', async () => {
  const actions = await readFile(new URL('../src/features/support/useSupportActions.js', import.meta.url), 'utf8');
  const start = actions.indexOf('const setAdminSupportStatus = async');
  const end = actions.indexOf('const createSupportTicket = async', start);
  assert.ok(start >= 0 && end > start, 'admin status handler must exist');
  const handler = actions.slice(start, end);

  assert.match(handler, /if \(status === 'resolved' \|\| status === 'closed'\)\s*\{\s*setSupportAdminSelectedId\(null\)/);
  assert.match(handler, /else if \(status === 'in_progress'\)\s*\{[\s\S]*?setSupportAdminSelectedId\(Number\(ticketId\)\)/);
  assert.match(handler, /setSupportAdminView\('active'\)/);
  assert.match(handler, /if \(status === 'resolved' \|\| status === 'closed'\)[\s\S]*?setSupportAdminSelectedId\(null\)[\s\S]*?else if \(status === 'in_progress'\)[\s\S]*?setSupportAdminSelectedId\(Number\(ticketId\)\)/);
  assert.match(handler, /setSupportAdminTickets\(current => current\.map/);
  assert.match(handler, /api\('support_admin_list'\)/);
  assert.doesNotMatch(handler, /await loadAdmin\(\)/);
});

test('creating a support ticket still sends the one initial moderation notification', async () => {
  const api = await apiText();
  const start = api.indexOf('case "support_create":');
  const end = api.indexOf('case "support_reply":', start);
  assert.ok(start >= 0 && end > start, 'support create API case must exist');
  const createCase = api.slice(start, end);
  assert.match(createCase, /\.from\("support_tickets"\)\s*\.insert/);
  assert.match(createCase, /\.from\("support_messages"\)\s*\.insert/);
  assert.match(createCase, /sendAdminReport\("support_ticket_created"/);
  assert.match(createCase, /Обращение №/);
});

test('taking a support ticket into work sends one Telegram event with the acting staff identity', async () => {
  const api = await apiText();
  const start = api.indexOf('case "support_admin_status":');
  const end = api.indexOf('case "admin_set_owner_verified":', start);
  assert.ok(start >= 0 && end > start, 'support admin status API case must exist');
  const statusCase = api.slice(start, end);

  assert.match(statusCase, /select\("id,user_tid,status"\)/);
  assert.match(statusCase, /statusChanged = ticket/);
  assert.match(statusCase, /\.eq\("status", ticket\.status\)\.select\("id"\)/);
  assert.match(statusCase, /if \(status === "in_progress" && statusChanged\)/);
  assert.match(statusCase, /getAdminActorLabel\(\)/);
  assert.match(statusCase, /sendAdminReport\("support_ticket_taken"/);
  assert.match(statusCase, /взял обращение в работу/);
  assert.match(statusCase, /вернул обращение в работу/);
  assert.match(statusCase, /if \(statusChanged && \["resolved", "closed"\]\.includes\(status\)\)/);
});
