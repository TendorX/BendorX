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


test('favorite action delegates favorite mutation to the database RPC', async () => {
  const source = await readFile(
    path.join(root, 'supabase/functions/api/handlers/community-actions.ts'),
    'utf8',
  );
  const match = source.match(/case "fav": \{([\s\S]*?)\n\s*break;\n\s*\}/);
  assert.ok(match, 'favorite action handler must exist');

  const action = match[1];
  assert.equal(action.includes('.from("profiles")'), false, 'favorite action must not add a separate app-level profile restriction');
  assert.equal(action.includes('actor.banned'), false, 'favorite action must not introduce a separate banned-profile gate');
  assert.match(action, /rpc\("tx_fav"/, 'favorite action must call the database RPC');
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
    path.join(root, 'supabase/migrations/20261202084151_align_profile_roles.sql'),
    'utf8',
  );

  assert.match(migration, /if exists\s*\([\s\S]*role not in \('user', 'moderator', 'admin', 'master_admin'\)/);
  assert.match(migration, /raise exception 'Cannot tighten profiles_role_check/);
  assert.match(migration, /check \(role in \('user', 'moderator', 'admin', 'master_admin'\)\)/);
  assert.match(migration, /role in \('master_admin', 'admin', 'moderator'\)/);
});

test('community reports grants migration only revokes non-CRUD privileges', async () => {
  const migration = await readFile(
    path.join(root, 'supabase/migrations/20261202084154_revoke_excess_community_report_privileges.sql'),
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
    path.join(root, 'supabase/migrations/20261202084151_align_profile_roles.sql'),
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
  const avatarLookup = source.indexOf('validateCommunityAvatarObject(db, avatar)');
  const submitRpc = source.indexOf('rpc("tx_submit_multi_complete"');
  const avatarArgument = source.indexOf('p_avatar_path: avatar || null');

  assert.notEqual(avatarValidation, -1);
  assert.notEqual(avatarLookup, -1);
  assert.notEqual(submitRpc, -1);
  assert.notEqual(avatarArgument, -1);
  assert.ok(avatarValidation < avatarLookup, 'avatar path must be validated before downloading the object');
  assert.ok(avatarLookup < submitRpc, 'uploaded file bytes must be verified before creating the community');
  assert.ok(submitRpc < avatarArgument, 'verified avatar path must be persisted by the atomic submission RPC');
});


test('community submission preserves the supergroup kind', async () => {
  const source = await readFile(
    path.join(root, 'supabase/functions/api/handlers/community-submission-create.ts'),
    'utf8',
  );

  assert.match(source, /p_kind: cleanText\(body\.kind, 12\)/);
  const migration = await readFile(
    path.join(root, 'supabase/migrations/20261202084243_atomic_community_submission.sql'),
    'utf8',
  );
  assert.match(migration, /p_kind in \('group', 'supergroup', 'channel'\)/);
});


test('category count migration excludes soft-deleted communities and pins search path', async () => {
  const migration = await readFile(
    path.join(root, 'supabase/migrations/20261202084158_harden_tx_categories.sql'),
    'utf8',
  );

  assert.match(migration, /security definer/i);
  assert.match(migration, /set search_path = ''/i);
  assert.match(migration, /m\.deleted_at is null/i);
  assert.match(migration, /public\.communities/);
  assert.match(migration, /public\.categories/);
});


test('community edit notifications include website URL changes', async () => {
  const submissionSource = await readFile(
    path.join(root, 'supabase/functions/api/handlers/community-submission-edits.ts'),
    'utf8',
  );
  const moderationSource = await readFile(
    path.join(root, 'supabase/functions/api/handlers/moderation-edit.ts'),
    'utf8',
  );

  assert.match(submissionSource, /website_url: cleanWebsiteUrl\(body\.website_url\)/);
  assert.match(submissionSource, /changed_fields[\s\S]*changesLabel/);
  assert.match(moderationSource, /select\("id,title,description,kind,category_ids,avatar_path,website_url"\)/);
  assert.match(moderationSource, /beforeEdit\.website_url[\s\S]*proposedWebsiteUrl[\s\S]*ссылка на сайт/);
});


test('direct admin community edit labels website URL changes in Russian', async () => {
  const source = await readFile(
    path.join(root, 'supabase/functions/api/handlers/community-admin-profile.ts'),
    'utf8',
  );

  assert.match(source, /website_url:\s*"ссылка на сайт"/);
});


test('staff search recognizes numeric Telegram IDs', async () => {
  const source = await readFile(
    path.join(root, 'supabase/functions/api/handlers/staff.ts'),
    'utf8',
  );

  assert.ok(source.includes('if (/^' + String.fromCharCode(92) + 'd+$/.test(needle)) {'));
  assert.equal(/^\d+$/.test('8426423925'), true);
  assert.equal(/^\d+$/.test('not-a-telegram-id'), false);
});


test('user support creation and replies use persistent database rate limits', async () => {
  const source = await readFile(
    path.join(root, 'supabase/functions/api/handlers/support-user.ts'),
    'utf8',
  );

  assert.match(source, /p_action: "support_create",[\s\S]*p_limit: 5,[\s\S]*p_window_seconds: 3600/);
  assert.match(source, /p_action: "support_reply",[\s\S]*p_limit: 30,[\s\S]*p_window_seconds: 3600/);
});


test('community report submissions use a persistent per-user rate limit', async () => {
  const source = await readFile(
    path.join(root, 'supabase/functions/api/handlers/community-reports.ts'),
    'utf8',
  );

  const limiter = source.indexOf('p_action: "report_submit"');
  const profilePhotoLookup = source.indexOf('await cacheTelegramProfilePhoto(tid)');
  const reportInsert = source.indexOf('.from("community_reports")');

  assert.ok(limiter >= 0);
  assert.ok(profilePhotoLookup > limiter);
  assert.ok(reportInsert > limiter);
  assert.match(source, /p_action: "report_submit",[\s\S]*p_limit: 10,[\s\S]*p_window_seconds: 3600/);
});

test('favorite toggle serializes on the community row before changing favorites', async () => {
  const migration = await readFile(
    path.join(root, 'supabase/migrations/20261202084208_serialize_favorite_toggles.sql'),
    'utf8',
  );

  const lock = migration.indexOf('for update');
  const deletion = migration.indexOf('delete from public.favorites');
  const insertion = migration.indexOf('insert into public.favorites');
  const availabilityCheck = migration.indexOf("c.status = 'approved'");

  assert.ok(lock >= 0, 'favorite toggle must lock the community row');
  assert.ok(availabilityCheck >= 0 && availabilityCheck < lock, 'availability must be checked by the locking query');
  assert.ok(deletion > lock, 'favorite deletion must happen after acquiring the community lock');
  assert.ok(insertion > lock, 'favorite insertion must happen after acquiring the community lock');
  assert.match(migration, /set search_path = ''/i);
  assert.match(migration, /using errcode = 'TX002'/i);
});

test('moderation decisions require a pending community and stale decisions return HTTP 409', async () => {
  const migration = await readFile(
    path.join(root, 'supabase/migrations/20261202084211_guard_moderation_pending_status.sql'),
    'utf8',
  );
  const api = await readFile(apiPath, 'utf8');

  assert.match(migration, /where id = p_id\s+and status = 'pending'\s+and deleted_at is null/i);
  assert.match(migration, /using errcode = 'TX409'/i);
  assert.match(migration, /Заявка уже рассмотрена другим модератором/);
  assert.match(api, /error\.code === "TX409"[\s\S]*new ApiError\(409/);
});

test('failed Telegram authentication does not trigger outbound Telegram API requests', async () => {
  const source = await readFile(apiPath, 'utf8');
  const authFailure = source.match(/if \(!verified\) \{([\s\S]*?)\n    \}/);

  assert.ok(authFailure, 'failed-authentication branch must exist');
  assert.doesNotMatch(authFailure[1], /fetch\s*\(/, 'unauthenticated requests must not trigger outbound requests');
  assert.doesNotMatch(authFailure[1], /getMe/, 'failed authentication must not call Telegram getMe');
  assert.match(authFailure[1], /configuredSecretNames/);
});

test('banned accounts cannot obtain community media upload URLs', async () => {
  const source = await readFile(
    path.join(root, 'supabase/functions/api/handlers/storage.ts'),
    'utf8',
  );
  const action = source.match(/case "upload_url": \{([\s\S]*?)\n\s*break;\n\s*\}/)?.[1] ?? '';
  const profileLookup = action.indexOf('.from("profiles")');
  const bannedCheck = action.indexOf('actor.banned');
  const rateLimit = action.indexOf('tx_rate_limit_consume');
  const signedUrl = action.indexOf('createSignedUploadUrl');

  assert.ok(profileLookup >= 0 && bannedCheck > profileLookup);
  assert.ok(rateLimit > bannedCheck, 'banned check must happen before consuming upload quota');
  assert.ok(signedUrl > rateLimit, 'signed upload URL must be issued only after access and rate-limit checks');
});

test('connected community picker bounds concurrent Telegram API fan-out', async () => {
  const source = await readFile(
    path.join(root, 'supabase/functions/api/handlers/connected-chats.ts'),
    'utf8',
  );

  assert.match(source, /mapWithConcurrency\(connected \|\| \[\], 5,/);
  assert.match(source, /workerCount = Math\.min\(items\.length/);
  assert.doesNotMatch(source, /Promise\.all\(\(connected \|\| \[\]\)\.map/);
});

test('adaptive catalog preserves secondary categories and escapes literal LIKE wildcards', async () => {
  const migration = await readFile(
    path.join(root, 'supabase/migrations/20261202084158_harden_tx_categories.sql'),
    'utf8',
  );

  assert.match(migration, /coalesce\(nullif\(m\.category_ids, '\{\}'::integer\[\]\), array\[m\.category_id\]\) as category_ids/);
  assert.match(migration, /p_cat is null or p_cat = any\(r\.category_ids\)/);
  assert.match(migration, /category_match\.id = any\(r\.category_ids\)/);
  assert.match(migration, /chr\(92\), chr\(92\) \|\| chr\(92\)/);
  assert.match(migration, /'%', chr\(92\) \|\| '%'/);
  assert.match(migration, /'_', chr\(92\) \|\| '_'/);
  assert.match(migration, /set search_path = ''/i);
  assert.match(migration, /extensions\.word_similarity/);
});
