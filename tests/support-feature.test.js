import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('support state is isolated without changing the support screen state contract', async () => {
  const [state, app, page, modal] = await Promise.all([
    read('../src/features/support/useSupportState.js'),
    read('../src/App.jsx'),
    read('../src/components/SupportPage.jsx'),
    read('../src/components/SupportAdminModal.jsx'),
  ]);

  for (const name of [
    'supportTickets', 'supportUnread', 'supportAdminUnread', 'supportLoading',
    'supportCreateOpen', 'supportSubject', 'supportCategory', 'supportMessage',
    'supportReplyDraft', 'supportSelectedTicketId', 'supportSending',
    'supportAdminTickets', 'supportAdminSelectedId', 'supportAdminOpen',
    'supportAdminView', 'supportAdminReplyDraft', 'supportAdminSending',
  ]) {
    assert.match(state, new RegExp('const \\[' + name + ', set' + name[0].toUpperCase() + name.slice(1) + '\\] = useState'));
    assert.match(app, new RegExp('\\b' + name + '\\b'));
  }

  assert.match(app, /useSupportState\(\)/);
  assert.match(app, /useSupportActions\(\{ api, notify, initData, isStaff, state: supportState \}\)/);
  assert.match(page, /supportSelectedTicketId/);
  assert.match(page, /createSupportTicket/);
  assert.match(page, /openSupportTicket/);
  assert.match(modal, /openTicket/);
  assert.match(modal, /replyTicket/);
  assert.match(modal, /setStatus/);
});

test('support actions preserve existing API contracts and loading states', async () => {
  const [actions, app, api] = await Promise.all([
    read('../src/features/support/useSupportActions.js'),
    read('../src/App.jsx'),
    read('../supabase/functions/api/index.ts'),
  ]);

  for (const action of [
    'support_list', 'support_conversation', 'support_create', 'support_reply', 'support_admin_list', 'support_admin_conversation',
    'support_admin_reply', 'support_mark_read', 'support_admin_mark_read',
    'support_admin_status',
  ]) {
    assert.ok(api.includes('case "' + action + '"'), 'missing backend action ' + action);
  }

  assert.match(actions, /api\('support_create', \{[\s\S]*?subject: supportSubject\.trim\(\)[\s\S]*?category: supportCategory[\s\S]*?message: supportMessage\.trim\(\)/);
  assert.match(actions, /api\('support_reply', \{ ticket_id: supportSelectedTicketId, message \}\)/);
  assert.match(actions, /api\('support_admin_reply', \{ ticket_id: supportAdminSelectedId, message \}\)/);
  assert.match(actions, /api\('support_admin_status', \{ ticket_id: ticketId, status \}\)/);
  assert.match(actions, /setSupportLoading\(true\)/);
  assert.match(actions, /finally \{[\s\S]*?if \(!quiet\) setSupportLoading\(false\)/);
  assert.match(actions, /setSupportSending\(true\)/);
  assert.match(actions, /finally \{\s*setSupportSending\(false\)/);
  assert.match(actions, /setSupportAdminSending\(true\)/);
  assert.match(actions, /finally \{\s*setSupportAdminSending\(false\)/);
  assert.match(actions, /supportSelectedTicketId \|\| supportAdminSelectedId \? 5000 : 30000/);
  assert.match(actions, /check\(\);/);
  assert.match(actions, /isStaff \? api\('support_admin_list'/);
  assert.match(app, /supportTickets=\{supportTickets\}/);
  assert.match(app, /<SupportAdminModal[^>]*open=\{supportAdminOpen\}/s);
});

test('support workflow is no longer implemented by the root App or legacy utility factories', async () => {
  const app = await read('../src/App.jsx');
  const [oldActions, oldTicketActions] = await Promise.all([
    read('../src/utils/supportActions.js').catch(() => ''),
    read('../src/utils/supportTicketActions.js').catch(() => ''),
  ]);

  assert.doesNotMatch(app, /createSupportActions|createSupportTicketActions/);
  assert.doesNotMatch(app, /const loadSupportTickets = useCallback/);
  assert.doesNotMatch(app, /const checkSupportUnread = async/);
  assert.doesNotMatch(app, /const \[supportTickets, setSupportTickets\] = useState/);
  assert.equal(oldActions, '');
  assert.equal(oldTicketActions, '');
});

test('user and staff support conversations scroll to the latest message', async () => {
  const [page, modal] = await Promise.all([
    read('../src/components/SupportPage.jsx'),
    read('../src/components/SupportAdminModal.jsx'),
  ]);

  assert.match(page, /useLayoutEffect\(\(\) =>/);
  assert.match(page, /conversation\.scrollTop = conversation\.scrollHeight/);
  assert.match(page, /olderMessagesPrepended/);
  assert.match(page, /previous\.scrollTop \+ \(conversation\.scrollHeight - previous\.scrollHeight\)/);
  assert.doesNotMatch(page, /scrollTo\(\{ top: conversation\.scrollHeight, behavior: 'smooth' \}\)/);
  assert.match(page, /supportSelectedTicketId, messageCount, firstMessageId, lastMessageId/);
  assert.match(page, /support-user-ticket-backdrop/);
  assert.match(page, /support-user-ticket-dialog/);
  assert.match(page, /support-user-reply-form/);
  assert.match(page, /className="support-conversation support-admin-conversation" ref=\{conversationRef\}/);

  assert.match(modal, /useRef\(null\)/);
  assert.match(modal, /lastElementChild;[\s\S]*?lastMessage\.scrollIntoView\(\{ behavior: 'smooth', block: 'end' \}\)/);
  assert.match(modal, /\[open, selectedId, messageCount\]/);
  assert.match(modal, /support-admin-conversation" ref=\{conversationRef\}/);
});


test('mobile user support chat keeps the composer above bottom navigation', async () => {
  const css = await read('../src/styles.css');
  assert.match(css, /\.support-user-ticket-backdrop[\s\S]*?inset:0 0 calc\(58px \+ env\(safe-area-inset-bottom\)\)/);
  assert.match(css, /\.support-user-ticket-dialog \.support-admin-conversation[\s\S]*?overflow-y:auto/);
  assert.match(css, /\.support-user-ticket-dialog \.support-user-reply-form[\s\S]*?flex:0 0 auto/);
  assert.doesNotMatch(css, /\.main-content:has\(\.support-screen-chat\)/);
});


test('mobile user support ticket uses separate header, scroll body and composer rows', async () => {
  const [page, css] = await Promise.all([
    read('../src/components/SupportPage.jsx'),
    read('../src/styles.css'),
  ]);
  assert.ok(page.includes('className="support-user-chat-body"'));
  assert.ok(page.indexOf('support-user-chat-body') < page.indexOf('support-conversation support-admin-conversation'));
  assert.ok(page.indexOf('support-conversation support-admin-conversation') < page.indexOf('support-user-reply-form'));
  assert.ok(css.includes('grid-template-rows:auto minmax(0,1fr) auto!important'));
  assert.ok(css.includes('.support-user-ticket-dialog .support-user-chat-body'));
  assert.ok(css.includes('overflow-y:auto!important'));
  assert.ok(css.includes('min-height:64px!important'));
});


test('support admin ticket contact requests the Telegram ID button for the selected ticket', async () => {
  const [modal, app, navigation] = await Promise.all([
    read('../src/components/SupportAdminModal.jsx'),
    read('../src/App.jsx'),
    read('../src/utils/telegramNavigationActions.js'),
  ]);
  assert.ok(modal.includes('Связаться'));
  assert.ok(modal.includes('requestSupportAuthorContact(ticket.user_tid,ticket.id)'));
  assert.ok(modal.includes('disabled={!ticket.user_tid}'));
  assert.ok(app.includes('requestSupportAuthorContact={requestSupportAuthorContact}'));
  assert.ok(navigation.includes('const requestSupportAuthorContact = async (userId, ticketId) =>'));
  assert.ok(navigation.includes("api('support_admin_contact', { ticket_id: targetTicketId })"));
  assert.ok(navigation.includes('Ссылка отправлена в чат администрации'));
  const supportHandler = navigation.slice(navigation.indexOf('const requestSupportAuthorContact = async'), navigation.indexOf('  return { openTelegram'));
  assert.ok(!supportHandler.includes('https://t.me/user?id='));
});

test('support contact API sends the Telegram ID inline button and reports privacy restrictions', async () => {
  const api = await read('../supabase/functions/api/index.ts');
  const start = api.indexOf('case "support_admin_contact"');
  const end = api.indexOf('case "support_admin_conversation"', start);
  assert.ok(start >= 0 && end > start, 'support contact API action must exist');
  const action = api.slice(start, end);
  assert.match(action, /\["master_admin","admin","moderator"\]\.includes\(actor\.role\)/);
  assert.match(action, /from\("support_tickets"\)[\s\S]*?select\("id,user_tid"\)/);
  assert.match(action, /url:\s*"tg:\/\/user\?id="/);
  assert.match(action, /BENDORX_ADMIN_CHAT_ID/);
  assert.match(action, /BUTTON_USER_PRIVACY_RESTRICTED/);
  assert.match(action, /Telegram ограничил открытие профиля этого автора настройками приватности/);
  assert.doesNotMatch(action, /select\("username"\)|https:\/\/t\.me\//);
});


test('support privacy restriction toast is layered above all application modals', async () => {
  const css = await read('../src/styles.css');
  const toastRule = css.match(/\.toast-message\s*\{([^}]*)\}/);
  assert.ok(toastRule, 'global toast style must exist');
  const zIndex = Number(toastRule[1].match(/z-index\s*:\s*(\d+)/)?.[1]);
  assert.ok(Number.isFinite(zIndex) && zIndex > 100000, 'toast must stack above the highest application modal layer');
  assert.match(toastRule[1], /pointer-events\s*:\s*none/);
});
