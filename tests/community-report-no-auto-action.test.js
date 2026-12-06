import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

async function readReportHandler() {
  return readFile(
    path.join(root, 'supabase/functions/api/handlers/community-reports.ts'),
    'utf8',
  );
}

test('submitting a report only records a pending report and never changes the community', async () => {
  const source = await readReportHandler();
  const submitStart = source.indexOf('case "report_submit":');
  const resolveStart = source.indexOf('case "report_resolve":', submitStart);
  assert.notEqual(submitStart, -1, 'report_submit handler exists');
  assert.notEqual(resolveStart, -1, 'report_resolve handler exists');

  const submit = source.slice(submitStart, resolveStart);
  assert.match(submit, /db\.from\("community_reports"\)\s*\.insert\(/);
  assert.match(submit, /Статус: ожидает рассмотрения\. Сообщество не изменено\./);
  assert.doesNotMatch(submit, /db\.from\("communities"\)\s*\.update\(/);
  assert.doesNotMatch(submit, /rpc\("tx_resolve_report"/);
  assert.doesNotMatch(submit, /\b(?:freeze|archive|delete)\b/i);
});

test('community actions are available only during explicit report resolution', async () => {
  const source = await readReportHandler();
  const resolveStart = source.indexOf('case "report_resolve":');
  const defaultStart = source.indexOf('default:', resolveStart);
  assert.notEqual(resolveStart, -1, 'report_resolve handler exists');
  assert.notEqual(defaultStart, -1, 'report handler switch has a default branch');

  const resolve = source.slice(resolveStart, defaultStart);
  assert.match(resolve, /!\["none", "freeze", "delete"\]\.includes\(action\)/);
  assert.match(resolve, /status === "dismissed" && action !== "none"/);
  assert.match(resolve, /rpc\("tx_resolve_report"/);
  assert.match(resolve, /none: "Сообщество оставлено без изменений"/);
  assert.match(resolve, /freeze: "Сообщество временно заморожено и скрыто из каталога"/);
  assert.match(resolve, /delete: "Сообщество перемещено в архив удалённых/);
});
