import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('admin promotion list remains isolated in its existing data hook', async () => {
  const [hook, app] = await Promise.all([
    read('../src/features/promotions/usePromotionAdminData.js'),
    read('../src/App.jsx'),
  ]);

  assert.match(hook, /useState\(\[\]\)/);
  assert.match(hook, /if \(!initData \|\| !\['master_admin', 'admin'\]\.includes\(role\)\) return/);
  assert.match(hook, /api\('promotion_admin_list'\)/);
  assert.match(hook, /setPromotionAdminRows\(rows \|\| \[\]\)/);
  assert.match(hook, /\[api, initData, role\]/);
  assert.match(app, /usePromotionAdminData\(\{ api, initData, role: me\?\.role \}\)/);
  assert.match(app, /loadPromotionAdmin\(\)\.catch\(\(\) => \{\}\)/);
  assert.match(app, /promotionAdminRows\.filter\(row/);
});

test('administrative banner state and actions are isolated in the promotions feature', async () => {
  const [management, app] = await Promise.all([
    read('../src/features/promotions/usePromotionAdminManagement.js'),
    read('../src/App.jsx'),
  ]);

  for (const state of [
    'promotionAdminCommunityId', 'promotionAdminCommunityQuery', 'promotionAdminDuration',
    'promotionAdminAllowReplacement', 'promotionAdminSaving', 'promotionAdminSelected',
    'promotionAdminDayDelta', 'promotionAdminForeverDraft', 'promotionAdminFiniteDays',
    'promotionAdminConfirm', 'promotionAdminConfirming', 'promotionAdminOpen',
    'promotionAdminAddOpen',
  ]) {
    assert.match(management, new RegExp('const \\[' + state + ', set' + state[0].toUpperCase() + state.slice(1) + '\\] = useState'));
  }

  assert.match(management, /api\('promotion_admin_create'/);
  assert.match(management, /api\('promotion_admin_update'/);
  assert.match(management, /api\('promotion_remove'/);
  assert.match(management, /Promise\.all\(\[loadPromotionAdmin\(\), loadPromotions\(\)\]\)/);
  assert.match(management, /if \(!promotionAdminConfirm \|\| promotionAdminConfirming\) return/);
  assert.match(app, /import usePromotionAdminManagement from '\.\/features\/promotions\/usePromotionAdminManagement\.js'/);
  assert.match(app, /usePromotionAdminManagement\(\{ api, notify, loadPromotionAdmin, loadPromotions, role: me\?\.role \}\)/);
  assert.doesNotMatch(app, /const \[promotionAdminCommunityId, setPromotionAdminCommunityId\] = useState/);
  assert.doesNotMatch(app, /const removePromotion = async/);
  assert.doesNotMatch(app, /createPromotionAdminActions/);
});

test('administrative list API remains role-protected on the server', async () => {
  const api = await read('../supabase/functions/api/index.ts');
  assert.match(api, /case "promotion_admin_list":/);
  assert.match(api, /Доступно только администраторам/);
  assert.match(api, /\.from\("promotions"\)/);
});
