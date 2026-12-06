import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('submitting a community report only stores it for administration and does not change the community', async () => {
  const source = await readFile(path.join(root, 'supabase/functions/api/index.ts'), 'utf8');
  const submitStart = source.indexOf('case "report_submit":');
  const resolveStart = source.indexOf('case "report_resolve":', submitStart);
  assert.notEqual(submitStart, -1, 'report_submit handler exists');
  assert.notEqual(resolveStart, -1, 'report_resolve handler exists');

  const submit = source.slice(submitStart, resolveStart);
  assert.match(submit, /db\.from\("community_reports"\)\s*\.insert\(/);
  assert.match(submit, /Сообщество не изменено/);
  assert.doesNotMatch(submit, /db\.from\("communities"\)\s*\.update\(/);
  assert.doesNotMatch(submit, /rpc\("tx_resolve_report"/);
  assert.doesNotMatch(submit, /\b(?:freeze|archive|delete)\b/i);
});

test('community freeze or archive can happen only through explicit report resolution by administration', async () => {
  const source = await readFile(path.join(root, 'supabase/functions/api/index.ts'), 'utf8');
  const resolveStart = source.indexOf('case "report_resolve":');
  assert.notEqual(resolveStart, -1, 'report_resolve handler exists');
  const nextCase = source.indexOf('\n      case "', resolveStart + 1);
  const resolve = source.slice(resolveStart, nextCase < 0 ? undefined : nextCase);

  assert.match(resolve, /!\["none", "freeze", "delete"\]\.includes\(action\)/);
  assert.match(resolve, /status === "dismissed" && action !== "none"/);
  assert.match(resolve, /rpc\("tx_resolve_report"/);
  assert.match(resolve, /none: "Сообщество оставлено без изменений"/);
  assert.match(resolve, /freeze: "Сообщество временно заморожено и скрыто из каталога"/);
  assert.match(resolve, /delete: "Сообщество перемещено в архив удалённых/);
});
