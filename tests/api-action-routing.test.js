import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const apiPath = path.join(root, 'supabase/functions/api/index.ts');
const handlersPath = path.join(root, 'supabase/functions/api/handlers');

const extractActions = (source) => (
  [...source.matchAll(/case\s+"([^"]+)"/g)].map((match) => match[1])
);

test('API actions are routed exactly once', async () => {
  const apiSource = await readFile(apiPath, 'utf8');
  const routeActions = extractActions(apiSource);

  assert.equal(
    new Set(routeActions).size,
    routeActions.length,
    'API router contains duplicate action cases',
  );

  const handlerFiles = (await readdir(handlersPath)).filter((name) => name.endsWith('.ts'));
  const handlerActions = [];

  for (const fileName of handlerFiles) {
    const source = await readFile(path.join(handlersPath, fileName), 'utf8');
    handlerActions.push(...extractActions(source));
  }

  assert.equal(
    new Set(handlerActions).size,
    handlerActions.length,
    'An action is implemented in more than one domain handler',
  );

  const routeSet = new Set(routeActions);
  const handlerSet = new Set(handlerActions);

  // Subscription check stays in the entry point because it is part of auth gating.
  const unhandled = routeActions.filter((action) => action !== 'check_subscription' && !handlerSet.has(action));
  const unregistered = handlerActions.filter((action) => !routeSet.has(action));

  assert.deepEqual(unhandled, [], 'Some API actions have no domain handler');
  assert.deepEqual(unregistered, [], 'Some domain handlers are not reachable from the API router');
});


test('favorite action checks account restrictions before changing favorites', async () => {
  const source = await readFile(
    path.join(root, 'supabase/functions/api/handlers/community-actions.ts'),
    'utf8',
  );
  const match = source.match(/case "fav": \{([\s\S]*?)\n\s*break;\n\s*\}/);
  assert.ok(match, 'favorite action handler must exist');

  const action = match[1];
  const profileLookup = action.indexOf('.from("profiles")');
  const bannedCheck = action.indexOf('if (!actor || actor.banned)');
  const favoriteRpc = action.indexOf('rpc("tx_fav"');

  assert.notEqual(profileLookup, -1, 'favorite action must load the current profile');
  assert.notEqual(bannedCheck, -1, 'favorite action must reject banned or missing profiles');
  assert.notEqual(favoriteRpc, -1, 'favorite action must still call the database RPC');
  assert.ok(profileLookup < bannedCheck, 'profile lookup must happen before the ban check');
  assert.ok(bannedCheck < favoriteRpc, 'ban check must happen before the favorite mutation');
});


test('support staff access matches the four application roles', async () => {
  const source = await readFile(
    path.join(root, 'supabase/functions/api/handlers/support-admin.ts'),
    'utf8',
  );

  assert.equal(source.includes('"analyst"'), false, 'legacy analyst role must not access support data');
  assert.match(source, /\["master_admin",\s*"admin",\s*"moderator"\]/);
});

test('profile role migration preserves existing data and enforces four roles', async () => {
  const migration = await readFile(
    path.join(root, 'supabase/migrations/20261201090000_align_profile_roles.sql'),
    'utf8',
  );

  assert.match(migration, /if exists\s*\([\s\S]*role not in \('user', 'moderator', 'admin', 'master_admin'\)/);
  assert.match(migration, /raise exception 'Cannot tighten profiles_role_check/);
  assert.match(migration, /check \(role in \('user', 'moderator', 'admin', 'master_admin'\)\)/);
  assert.match(migration, /role in \('master_admin', 'admin', 'moderator'\)/);
});

test('community reports grants migration only revokes non-CRUD privileges', async () => {
  const migration = await readFile(
    path.join(root, 'supabase/migrations/20261201090100_revoke_excess_community_report_privileges.sql'),
    'utf8',
  );

  assert.match(migration, /revoke truncate, references, trigger, maintain/i);
  assert.match(migration, /alter default privileges for role postgres in schema public/i);
  assert.doesNotMatch(migration, /revoke\s+(all|select|insert|update|delete)/i);
});


test('frontend staff access uses only the four supported application roles', async () => {
  const source = await readFile(
    path.join(root, 'src/config/appConfig.js'),
    'utf8',
  );

  assert.match(source, /export const STAFF = \['master_admin', 'admin', 'moderator'\]/);
  assert.doesNotMatch(source, /analyst/);
});


test('staff helper migration pins an empty search path', async () => {
  const migration = await readFile(
    path.join(root, 'supabase/migrations/20261201090000_align_profile_roles.sql'),
    'utf8',
  );

  assert.match(migration, /set search_path = ''/);
});


test('community avatar is validated before the submission RPC', async () => {
  const source = await readFile(
    path.join(root, 'supabase/functions/api/handlers/community-submission-create.ts'),
    'utf8',
  );

  const avatarValidation = source.indexOf('const avatar = typeof body.avatar');
  const avatarLookup = source.indexOf('.list("a/" + tid, { search: filename })');
  const submitRpc = source.indexOf('rpc("tx_submit_multi"');
  const avatarSave = source.indexOf('if (avatar) designUpdate.avatar_path = avatar');

  assert.notEqual(avatarValidation, -1);
  assert.notEqual(avatarLookup, -1);
  assert.notEqual(submitRpc, -1);
  assert.notEqual(avatarSave, -1);
  assert.ok(avatarValidation < avatarLookup, 'avatar path must be validated before storage lookup');
  assert.ok(avatarLookup < submitRpc, 'uploaded file must be verified before creating the community');
  assert.ok(submitRpc < avatarSave, 'verified avatar path must be saved with the community design');
});


test('community submission preserves the supergroup kind', async () => {
  const source = await readFile(
    path.join(root, 'supabase/functions/api/handlers/community-submission-create.ts'),
    'utf8',
  );

  assert.match(source, /body\.kind === "channel" \|\| body\.kind === "supergroup" \? body\.kind : "group"/);
});


test('category count migration excludes soft-deleted communities and pins search path', async () => {
  const migration = await readFile(
    path.join(root, 'supabase/migrations/20261201110000_harden_tx_categories.sql'),
    'utf8',
  );

  assert.match(migration, /security definer/i);
  assert.match(migration, /set search_path = ''/i);
  assert.match(migration, /m\.deleted_at is null/i);
  assert.match(migration, /public\.communities/);
  assert.match(migration, /public\.categories/);
});
