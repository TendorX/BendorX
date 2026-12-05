import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readBotKindMigration = async () => {
  const directory = path.join(root, 'supabase/migrations');
  const files = await readdir(directory);
  const file = files.includes('20261204082900_add_telegram_bot_kind.sql')
    ? '20261204082900_add_telegram_bot_kind.sql'
    : files.find((name) => name.endsWith('_fix_telegram_bot_kind_validation.sql'));
  assert.ok(file, 'missing bot-kind validation migration');
  return readFile(path.join(directory, file), 'utf8');
};

test('new community submission persists profile fields and audit records atomically', async () => {
  const migration = await readFile(
    path.join(root, 'supabase/migrations/20261202084243_atomic_community_submission.sql'),
    'utf8',
  );
  const handler = await readFile(
    path.join(root, 'supabase/functions/api/handlers/community-submission-create.ts'),
    'utf8',
  );

  assert.match(migration, /from public\.profiles[\s\S]*?for update[\s\S]*?Аккаунт ограничен/);
  assert.match(migration, /role in \('master_admin', 'admin'\)[\s\S]*?then 'approved'[\s\S]*?else 'pending'/);
  assert.match(migration, /insert into public\.communities\([\s\S]*?website_url, avatar_path, card_theme, card_frame, card_emoji, owner_verified[\s\S]*?returning id into v_community_id/i);
  assert.match(migration, /insert into public\.audit_log[\s\S]*?'community_owner_verified'[\s\S]*?'telegram_bot'/i);
  assert.match(migration, /revoke all on function public\.tx_submit_multi_complete[\s\S]*?grant execute[\s\S]*?to service_role/i);
  assert.match(migration, /'aurora','galaxy','tropical'/);

  const submit = handler.slice(
    handler.indexOf('case "submit"'),
    handler.indexOf('// Очередь модерации', handler.indexOf('case "submit"')),
  );
  assert.match(submit, /rpc\("tx_submit_multi_complete"/);
  assert.match(submit, /p_private_link: privateChatId \? submittedLink : null/);
  assert.match(submit, /p_owner_verified: botVerifiedConnection/);
  assert.match(submit, /p_avatar_path: avatar \|\| null/);
  assert.doesNotMatch(submit, /rpc\("tx_submit_multi"/);
  assert.doesNotMatch(submit, /\.from\("communities"\)[\s\S]*?\.update\(/);
  assert.doesNotMatch(submit, /\.from\("audit_log"\)\.insert/);
  assert.ok(handler.includes('submitted.kind === "bot" ? "Бот"'));
});

test('community submission handles duplicate username races and accepts tracked bot creator status', async () => {
  const migration = await readFile(
    path.join(root, 'supabase/migrations/20261202084243_atomic_community_submission.sql'),
    'utf8',
  );
  const handler = await readFile(
    path.join(root, 'supabase/functions/api/handlers/community-submission-create.ts'),
    'utf8',
  );

  assert.match(migration, /exception when unique_violation then[\s\S]*using errcode = 'TX003'/i);
  assert.match(handler, /\.in\("bot_status", \["creator", "administrator"\]\)/);
  assert.match(handler, /\["creator", "administrator"\]\.includes\(String\(botMember\?\.status\)\)/);
});

test('bot-kind migration preserves the private invite URL validation regex', async () => {
  const baseMigration = await readFile(
    path.join(root, 'supabase/migrations/20261202084243_atomic_community_submission.sql'),
    'utf8',
  );
  const botMigration = await readBotKindMigration();
  const extractPrivateLinkPattern = (sql) => {
    const prefix = "and btrim(p_private_link) !~";
    const start = sql.indexOf(prefix);
    assert.notEqual(start, -1, 'private invite URL validation must exist');
    const quote = sql.indexOf("'", start + prefix.length);
    assert.notEqual(quote, -1, 'private invite URL pattern must start after the regex operator');
    const valueStart = quote + 1;
    const end = sql.indexOf("' then", valueStart);
    assert.notEqual(end, -1, 'private invite URL pattern must be terminated');
    return sql.slice(valueStart, end);
  };
  assert.equal(extractPrivateLinkPattern(botMigration), extractPrivateLinkPattern(baseMigration));
  assert.ok(botMigration.includes("and btrim(p_private_link) !~*"));
});
