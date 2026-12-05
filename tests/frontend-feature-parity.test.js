import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => readFile(path.join(root, file), 'utf8');

test('promotion carousel keeps the navigation controls and infinite-loop boundaries', async () => {
  const source = await read('src/features/promotions/components/PromotionCarousel.jsx');

  assert.match(source, /const \[activeIndex, setActiveIndex\] = useState\(0\)/);
  assert.match(source, /const updateActiveIndex = \(trackIndex\)/);
  assert.match(source, /const goToDot = \(dotIndex\)/);
  assert.match(source, /className="promotion-carousel-dots"/);
  assert.match(source, /onClick=\{\(\) => goToDot\(dotIndex\)\}/);
  assert.match(source, /currentIndex === slides\.length \+ 1 \|\| currentIndex === 0/);
});

test('home page preserves separate channel/chat and bot lists', async () => {
  const source = await read('src/features/home/HomePage.jsx');

  assert.match(source, /const \[homeKind, setHomeKind\] = useState\('communities'\)/);
  assert.match(source, /item\.kind === 'bot'/);
  assert.match(source, /className="home-kind-switch"/);
  assert.match(source, /homeKind === 'bots' \? 'Все боты' : 'Каналы \/ чаты'/);
});

test('report submission state is wired through the modular app and always released', async () => {
  const state = await read('src/features/moderation/useReportState.js');
  const action = await read('src/features/moderation/useModerationActions.js');
  const modal = await read('src/features/moderation/ModerationModals.jsx');
  const featureActions = await read('src/features/app/useAppFeatureActions.js');
  const modalProps = await read('src/features/app/appModalProps.js');

  assert.match(state, /useState\(false\).*reportSubmitting|reportSubmitting, setReportSubmitting/);
  assert.match(action, /if \(!details\?\.id \|\| reportSubmitting(?: \|\| reportSubmissionInFlightRef\.current)?\) return/);
  assert.match(action, /finally \{[\s\S]*?setReportSubmitting\(false\);[\s\S]*?\}/);
  assert.match(modal, /disabled=\{reportSubmitting\}/);
  assert.match(action, /reportCategory === 'other' && reportReason\.trim\(\)\.length < 3/);
  assert.match(featureActions, /reportSubmitting: coreState\.reportSubmitting,[\s\S]*?setReportSubmitting: coreState\.setReportSubmitting/);
  assert.match(modalProps, /reportOpen, details, setReportOpen, reportSubmitting, reportMode/);
});


test('rapid carousel gestures cannot reuse stale transition completion', async () => {
  const source = await read('src/features/promotions/components/PromotionCarousel.jsx');
  assert.match(source, /transitionStartedAtRef/);
  assert.match(source, /transitionFallbackRef/);
  assert.equal((source.match(/if \(!movingRef\.current \|\| dragRef\.current\.axis === 'horizontal'\) return;/g) || []).length, 2);
  assert.match(source, /event\.timeStamp \+ 1 < transitionStartedAtRef\.current/);
  assert.match(source, /clearSnapFrames\(true\)/);
});

test('bot discovery and leaderboard features are restored across UI and data layers', async () => {
  const catalog = await read('src/features/catalog/CatalogPage.jsx');
  const rating = await read('src/features/rating/RatingPage.jsx');
  const add = await read('src/features/communities/AddCommunityPage.jsx');
  const card = await read('src/features/communities/components/CommunityCard.jsx');
  const data = await read('src/features/catalog/useCatalogData.js');
  const preview = await read('supabase/functions/api/handlers/telegram-preview.ts');
  const admin = await read('supabase/functions/api/handlers/community-admin-profile.ts');

  assert.match(catalog, /catalogType === 'bots'/);
  assert.match(catalog, /item\.kind/);
  assert.match(rating, /leaderboardKind/);
  assert.match(add, />Бот<\/button>/);
  assert.match(add, /visibleCategories/);
  assert.match(card, /item\.kind === 'bot' \? 'Бот'/);
  assert.match(data, /p_kind: kind/);
  assert.match(preview, /requestedKind === "bot"/);
  assert.match(admin, /"supergroup", "bot"/);
  const adminEditMigration = await read('supabase/migrations/20261205010000_allow_bot_type_in_admin_community_edits.sql');
  assert.match(adminEditMigration, /tx_admin_edit_community/);
  assert.match(adminEditMigration, /''supergroup'', ''bot''/);
});

test('restored profile screens have their API routes and database migrations', async () => {
  const renderer = await read('src/features/app/AppScreenRenderer.jsx');
  const profile = await read('src/features/profile/ProfilePage.jsx');
  const api = await read('supabase/functions/api/index.ts');

  assert.match(renderer, /tab === 'category-subscriptions'/);
  assert.match(renderer, /tab === 'suggestions'/);
  assert.match(profile, /category-subscriptions/);
  assert.match(profile, /suggestions/);
  assert.match(api, /category_subscriptions_get/);
  assert.match(api, /category_subscriptions_save/);
  assert.match(api, /suggestion_create/);
  await read('supabase/migrations/20261204193411_category_subscriptions.sql');
  await read('supabase/migrations/20261204183611_create_improvement_suggestions.sql');
  await read('supabase/migrations/20261204092147_leaderboard_separate_bots_communities.sql');
});
