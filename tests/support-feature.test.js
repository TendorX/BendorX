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
  assert.match(app, /useSupportActions\(\{ api, notify, initData, isStaff, loadAdmin, state: supportState \}\)/);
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
    'support_list', 'support_create', 'support_reply', 'support_admin_list',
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
  assert.match(actions, /finally \{\s*setSupportLoading\(false\)/);
  assert.match(actions, /setSupportSending\(true\)/);
  assert.match(actions, /finally \{\s*setSupportSending\(false\)/);
  assert.match(actions, /setSupportAdminSending\(true\)/);
  assert.match(actions, /finally \{\s*setSupportAdminSending\(false\)/);
  assert.match(actions, /setInterval\(checkSupportUnread, 30000\)/);
  assert.match(actions, /if \(isStaff\)/);
  assert.match(app, /supportTickets=\{supportTickets\}/);
  assert.match(app, /supportAdminOpen=|<SupportAdminModal open=\{supportAdminOpen\}/);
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
