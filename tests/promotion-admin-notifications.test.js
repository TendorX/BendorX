import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const apiPath = new URL('../supabase/functions/api/index.ts', import.meta.url);

test('admin banner creation sends a report after the database insert succeeds', async () => {
  const api = await readFile(apiPath, 'utf8');
  const start = api.indexOf('case "promotion_admin_create":');
  const end = api.indexOf('case "promotion_admin_update":', start);
  assert.ok(start >= 0 && end > start, 'admin creation API case must exist');
  const createCase = api.slice(start, end);

  const insertAt = createCase.indexOf('.from("promotions").insert({');
  const reportAt = createCase.indexOf('sendAdminReport("promotion_added"');
  assert.ok(insertAt >= 0, 'admin promotion must still be inserted');
  assert.ok(reportAt > insertAt, 'admin report must be sent only after successful insert');
  assert.ok(createCase.includes('const { data: adminProfile, error: actorError }'), 'permission profile uses a distinct variable');
  assert.ok(createCase.includes('const actor = await getAdminActorLabel()'), 'notification actor label is declared separately');
  assert.ok(createCase.includes("📣 Администратор добавил баннер"), "report heading uses natural administrator wording");
  assert.match(createCase, /"Сообщество: " \+ communityTitle/);
  assert.match(createCase, /"Размещение №: " \+ created\.id/);
  assert.match(createCase, /"Рекламный слот: " \+ \(created\.slot_number/);
  assert.match(createCase, /"Срок: " \+ durationLabel/);
  assert.match(createCase, /allow_paid_replacement/);
  assert.match(createCase, /"Кто выполнил: " \+ actor\.role \+ " " \+ actor\.label/);
  assert.match(createCase, /timeZone: "Europe\/Moscow"/);
});

test('admin banner removal keeps its existing report event', async () => {
  const api = await readFile(apiPath, 'utf8');
  const start = api.indexOf('case "promotion_remove":');
  const end = api.indexOf('case "upload_url":', start);
  assert.ok(start >= 0 && end > start, 'admin removal API case must exist');
  assert.match(api.slice(start, end), /sendAdminReport\("promotion_removed"/);
});
