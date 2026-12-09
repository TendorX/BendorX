import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  shouldNotifySupportCounterpart,
  SUPPORT_NOTIFICATION_QUIET_PERIOD_MS,
} from '../supabase/functions/api/supportConversationFlow.js';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');
const apiText = () => read('../supabase/functions/api/index.ts');
const migrationText = () => read('../supabase/migrations/20261207165659_harden_support_transactions.sql');
const listMigrationText = () => read('../supabase/migrations/20261207165725_support_paged_lists.sql');
const readWatermarkMigrationText = () => read('../supabase/migrations/20261207171313_validate_support_read_watermarks.sql');
const unreadMigrationText = () => read('../supabase/migrations/20261207171113_support_global_unread_flags.sql');
const paginationIndexMigrationText = () => read('../supabase/migrations/20261207171437_support_queue_and_message_pagination_indexes.sql');
const readAuthMigrationText = () => read('../supabase/migrations/20261207171543_support_read_watermark_authorization_order.sql');

test('support notifications use a five-minute quiet period', () => {
  const now = Date.parse('2026-12-07T12:05:00.000Z');
  assert.equal(SUPPORT_NOTIFICATION_QUIET_PERIOD_MS, 5 * 60 * 1000);
  assert.equal(shouldNotifySupportCounterpart('2026-12-07T12:00:01.000Z', now), false);
  assert.equal(shouldNotifySupportCounterpart('2026-12-07T12:00:00.000Z', now), true);
  assert.equal(shouldNotifySupportCounterpart(null, now), true);
});

test('creating tickets is serialized per user and the ticket plus first message commit atomically', async () => {
  const [api, sql] = await Promise.all([apiText(), migrationText()]);
  const start = api.indexOf('case "support_create":');
  const end = api.indexOf('case "support_reply":', start);
  const createCase = api.slice(start, end);
  assert.match(createCase, /rpc\("tx_support_create"/);
  assert.doesNotMatch(createCase, /\.from\("support_tickets"\)\s*\.insert/);
  assert.match(sql, /from public\.profiles where tid = p_tid for update/);
  assert.match(sql, /v_open_count >= 5/);
  assert.match(sql, /insert into public\.support_tickets[\s\S]*?insert into public\.support_messages/);
});

test('user reply message, ticket status and quiet-period decision are one transaction', async () => {
  const [api, sql] = await Promise.all([apiText(), migrationText()]);
  const start = api.indexOf('case "support_reply":');
  const end = api.indexOf('case "support_admin_list":', start);
  const route = api.slice(start, end);
  assert.match(route, /rpc\("tx_support_user_reply"/);
  assert.match(route, /data\?\.should_notify_staff/);
  assert.match(sql, /function public\.tx_support_user_reply/);
  assert.match(sql, /for update/);
  assert.match(sql, /insert into public\.support_messages/);
  assert.match(sql, /update public\.support_tickets set status=v_new_status,updated_at=v_message\.created_at/);
});

test('staff reply is guarded by in_progress and sends a Telegram notice after the five-minute quiet period', async () => {
  const [api, sql] = await Promise.all([apiText(), migrationText()]);
  const start = api.indexOf('case "support_admin_reply":');
  const end = api.indexOf('case "support_mark_read":', start);
  const route = api.slice(start, end);
  assert.match(route, /rpc\("tx_support_admin_reply"/);
  assert.match(route, /data\?\.should_notify_user === true/);
  assert.match(route, /\.select\("user_tid"\)/);
  assert.match(route, /api\.telegram\.org\/bot.*\/sendMessage/);
  assert.match(route, /Вам ответила техподдержка/);
  assert.match(route, /web_app:\s*\{\s*url:/);
  assert.match(route, /catch \(notificationError\)/);
  assert.match(sql, /role in \('master_admin','admin','moderator'\)/);
  assert.match(sql, /v_ticket\.status <> 'in_progress'/);
  assert.match(sql, /using errcode = 'TX409'/);
  assert.match(sql, /insert into public\.notifications/);
  assert.match(sql, /update public\.support_tickets set updated_at=v_message\.created_at/);
});

test('status transitions and close notification are atomic and idempotent', async () => {
  const [api, sql] = await Promise.all([apiText(), migrationText()]);
  const start = api.indexOf('case "support_admin_status":');
  const end = api.indexOf('case "admin_set_owner_verified":', start);
  const route = api.slice(start, end);
  assert.match(route, /rpc\("tx_support_admin_status"/);
  assert.match(route, /data\?\.status_changed/);
  assert.match(sql, /select \* into v_ticket from public\.support_tickets where id=p_ticket_id for update/);
  assert.match(sql, /v_changed := v_ticket\.status <> p_status/);
  assert.match(sql, /if p_status in \('resolved','closed'\)[\s\S]*?insert into public\.notifications/);
});

test('read markers stop at the last message actually loaded, so newer arrivals remain unread', async () => {
  const [api, sql, watermarkSql, authSql] = await Promise.all([apiText(), migrationText(), readWatermarkMigrationText(), readAuthMigrationText()]);
  assert.match(api, /readThrough=String\(body\.read_through/);
  assert.match(api, /tx_support_user_mark_read/);
  assert.match(api, /tx_support_staff_mark_read/);
  assert.match(sql, /greatest\(coalesce\(user_read_at,'-infinity'::timestamptz\),p_read_through\)/);
  assert.match(sql, /greatest\(coalesce\(staff_read_at,'-infinity'::timestamptz\),p_read_through\)/);
  assert.match(watermarkSql, /m\.ticket_id=p_ticket_id and m\.created_at=p_read_through/);
  assert.match(watermarkSql, /Граница прочитанных сообщений не найдена/);
  assert.ok(authSql.indexOf('t.id=p_ticket_id and t.user_tid=p_tid') < authSql.indexOf('m.ticket_id=p_ticket_id and m.created_at=p_read_through'));
});

test('support queues are paginated and return unread state without loading message bodies', async () => {
  const [api, sql, unreadSql, indexSql] = await Promise.all([apiText(), listMigrationText(), unreadMigrationText(), paginationIndexMigrationText()]);
  assert.match(api, /tx_support_user_list/);
  assert.match(api, /tx_support_admin_list/);
  assert.match(sql, /limit p_limit\+1/);
  assert.match(sql, /offset p_offset/);
  assert.match(sql, /unread_for_user/);
  assert.match(sql, /unread_for_staff/);
  assert.match(unreadSql, /'has_unread',v_has_unread/);
  assert.match(indexSql, /support_messages \(ticket_id, id desc\)/);
  assert.match(indexSql, /support_tickets \(updated_at desc, id desc\)/);
  assert.doesNotMatch(api.slice(api.indexOf('case "support_list":'), api.indexOf('case "support_conversation":')), /support_messages/);
  assert.doesNotMatch(api.slice(api.indexOf('case "support_admin_list":'), api.indexOf('case "support_admin_conversation":')), /support_messages/);
});

test('conversation history is fetched only for the selected ticket in bounded pages', async () => {
  const api = await apiText();
  for (const action of ['support_conversation','support_admin_conversation']) {
    const start = api.indexOf(`case "${action}":`);
    const end = api.indexOf('break;', start);
    const route = api.slice(start, end);
    assert.match(route, /limit\(51\)/);
    assert.match(route, /before_message_id/);
    assert.match(route, /has_more/);
    assert.match(route, /sender_name/);
  }
});

test('polling prevents overlapping requests and fetches message history only for open conversations', async () => {
  const hook = await read('../src/features/support/useSupportActions.js');
  assert.match(hook, /pollInFlight = useRef\(false\)/);
  assert.match(hook, /if \(pollInFlight\.current\) return/);
  assert.match(hook, /setInterval\(check, supportSelectedTicketId \|\| supportAdminSelectedId \? 5000 : 30000\)/);
  assert.match(hook, /support_conversation/);
  assert.match(hook, /support_admin_conversation/);
  assert.doesNotMatch(hook, /api\('support_list'\)[\s\S]{0,500}\.in\('ticket_id'/);
});

test('taking a ticket into work keeps its conversation open; resolving it closes it without reloading unrelated admin data', async () => {
  const hook = await read('../src/features/support/useSupportActions.js');
  const start = hook.indexOf('const setAdminSupportStatus');
  const end = hook.indexOf('const createSupportTicket', start);
  const handler = hook.slice(start, end);
  assert.match(handler, /setSupportAdminSelectedId\(Number\(ticketId\)\)/);
  assert.match(handler, /setSupportAdminView\('active'\)/);
  assert.match(handler, /setSupportAdminSelectedId\(null\)/);
  assert.doesNotMatch(handler, /loadAdmin\(/);
});

test('both support interfaces display real staff author names and expose older messages and ticket pages', async () => {
  const [page, modal] = await Promise.all([
    read('../src/components/SupportPage.jsx'),
    read('../src/components/SupportAdminModal.jsx'),
  ]);
  assert.match(page, /message\.sender_name/);
  assert.match(modal, /message\.sender_name/);
  assert.match(page, /messages_has_more/);
  assert.match(modal, /messages_has_more/);
  assert.match(page, /loadMoreSupportTickets/);
  assert.match(modal, /loadMoreTickets/);
});
