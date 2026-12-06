import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (file) => readFile(path.join(root, file), "utf8");

test("category subscription GET only returns active categories of the matching content type", async () => {
  const handler = await read("supabase/functions/api/handlers/category-subscriptions.ts");
  assert.match(handler, /rpc\("tx_categories", \{\}\)/);
  assert.match(handler, /new Map<number, string>/);
  assert.match(handler, /row\.content_type !== "communities"/);
  assert.match(handler, /!slug\.startsWith\("bot-"\)/);
  assert.match(handler, /row\.content_type !== "bots"/);
  assert.match(handler, /\.startsWith\("bot-"\)/);
});

test("failed subscription load and missing category catalog cannot submit an empty replacement", async () => {
  const page = await read("src/features/profile/CategorySubscriptionsPage.jsx");
  assert.match(page, /const \[loadError, setLoadError\] = useState\(false\)/);
  assert.match(page, /setLoadError\(true\)/);
  assert.match(page, /!loading && !saving && !loadError && categoriesReady/);
  assert.match(page, /if \(!canEdit\) return;/);
  assert.match(page, /Не удалось загрузить сохранённые подписки\. Обновите страницу перед сохранением\./);
  assert.match(page, /Не удалось загрузить список категорий\. Обновите страницу перед сохранением\./);
  assert.match(page, /disabled=\{!canEdit\}/);
});

test("category tabs and items stay locked while a full replacement save is in flight", async () => {
  const page = await read("src/features/profile/CategorySubscriptionsPage.jsx");
  const disabledCount = (page.match(/disabled=\{!canEdit\}/g) || []).length;
  assert.ok(disabledCount >= 4, "both tabs, category items and Save must use the same edit guard");
  assert.match(page, /const canEdit = !loading && !saving && !loadError && categoriesReady/);
});

test("server-side save validation remains strict for active category type", async () => {
  const migration = await read("supabase/migrations/20261205140000_serialize_category_subscription_saves.sql");
  assert.match(migration, /where c\.id is null or c\.slug like 'bot-%'/i);
  assert.match(migration, /where c\.id is null or c\.slug not like 'bot-%'/i);
  assert.match(migration, /for update;/i);
});
