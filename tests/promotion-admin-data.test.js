import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('admin promotion rows and loader are isolated in the promotions feature hook', async () => {
  const [hook, app, actions] = await Promise.all([
    read('../src/features/promotions/usePromotionAdminData.js'),
    read('../src/App.jsx'),
    read('../src/features/promotions/usePromotionAdminManagement.js'),
  ]);

  assert.match(hook, /useState\(\[\]\)/);
  assert.match(hook, /if \(!initData \|\| !\['master_admin', 'admin'\]\.includes\(role\)\) return/);
  assert.match(hook, /api\('promotion_admin_list'\)/);
  assert.match(hook, /setPromotionAdminRows\(rows \|\| \[\]\)/);
  assert.match(hook, /\[api, initData, role\]/);

  assert.match(app, /import usePromotionAdminData from '\.\/features\/promotions\/usePromotionAdminData\.js'/);
  assert.match(app, /usePromotionAdminData\(\{ api, initData, role: me\?\.role \}\)/);
  assert.doesNotMatch(app, /const \[promotionAdminRows, setPromotionAdminRows\] = useState/);
  assert.doesNotMatch(app, /const loadPromotionAdmin = useCallback/);
  assert.match(app, /loadPromotionAdmin\(\)\.catch\(\(\) => \{\}\)/);
  assert.match(actions, /loadPromotionAdmin\(\), loadPromotions\(\)/);
  assert.match(app, /promotionAdminRows\.filter\(row/);
});

test('existing admin promotion API action remains the source for the list', async () => {
  const api = await read('../supabase/functions/api/index.ts');
  assert.match(api, /case "promotion_admin_list":/);
  assert.match(api, /Доступно только администраторам/);
  assert.match(api, /\.from\("promotions"\)/);
});
