import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('account profile loading is independent from optional support and edit-history requests', async () => {
  const source = await readFile(
    path.join(root, 'src/features/app/useAppDataLoaders.js'),
    'utf8',
  );

  assert.match(source, /Promise\.allSettled\(\s*\[\s*api\('me'\),\s*api\('my_edits'\),\s*api\('support_list'\)/);
  assert.match(source, /if \(profileResult\.status === 'rejected'\)\s*\{\s*throw profileResult\.reason;/);
  assert.match(source, /editsResult\.status === 'fulfilled'[\s\S]*?current\?\.community_edits \|\| \[\]/);
  assert.match(source, /if \(ticketsResult\.status === 'fulfilled'\)[\s\S]*?setSupportTickets\(tickets\)/);
});

test('admin workspace data requests fail independently instead of blocking each other', async () => {
  const source = await readFile(
    path.join(root, 'src/features/app/useAppDataLoaders.js'),
    'utf8',
  );

  assert.match(source, /const \[queueResult, statsResult, supportResult\] = await Promise\.allSettled/);
  assert.match(source, /if \(queueResult\.status === 'fulfilled'\)[\s\S]*?setQueue/);
  assert.match(source, /if \(statsResult\.status === 'fulfilled'\)[\s\S]*?setStats/);
  assert.match(source, /if \(supportResult\.status === 'fulfilled'\)[\s\S]*?setSupportAdminTickets/);
});
