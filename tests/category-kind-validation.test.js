import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { categoriesMatchKind, validateCategoryKind } from '../supabase/functions/api/handlers/category-kind-validation.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('bot publications accept only bot categories', () => {
  assert.equal(categoriesMatchKind([
    { id: 10, slug: 'bot-ai' },
    { id: 11, slug: 'bot-games' },
  ], [10, 11], 'bot'), true);
  assert.equal(categoriesMatchKind([
    { id: 10, slug: 'bot-ai' },
    { id: 11, slug: 'games' },
  ], [10, 11], 'bot'), false);
});

test('channels and chats accept only regular categories', () => {
  const regular = [{ id: 20, slug: 'games' }, { id: 21, slug: 'news' }];
  assert.equal(categoriesMatchKind(regular, [20, 21], 'channel'), true);
  assert.equal(categoriesMatchKind(regular, [20, 21], 'group'), true);
  assert.equal(categoriesMatchKind([{ id: 20, slug: 'bot-games' }], [20], 'channel'), false);
});

test('missing or incomplete category rows are rejected', () => {
  assert.equal(categoriesMatchKind([{ id: 20, slug: 'games' }], [20, 21], 'channel'), false);
  assert.equal(categoriesMatchKind([], [20], 'channel'), false);
  assert.equal(categoriesMatchKind([{ id: 20, slug: 'bot-games' }], [20], 'BOT'), false);
  assert.equal(categoriesMatchKind([{ id: 20, slug: 'games' }], [20], 'unknown'), false);
});

test('database validation checks only active category rows', async () => {
  const db = {
    from(table) {
      assert.equal(table, 'categories');
      const query = {
        select(columns) { assert.equal(columns, 'id,slug'); return this; },
        in(column, ids) { assert.equal(column, 'id'); this.ids = ids; return this; },
        eq(column, value) {
          assert.equal(column, 'active');
          assert.equal(value, true);
          return Promise.resolve({ data: [{ id: 30, slug: 'bot-ai' }], error: null });
        },
      };
      return query;
    },
  };
  assert.deepEqual(await validateCategoryKind(db, [30], 'bot'), { valid: true, error: null });
});

test('create, owner edit, and admin edit all enforce category-kind matching', async () => {
  const files = [
    'supabase/functions/api/handlers/community-submission-create.ts',
    'supabase/functions/api/handlers/community-submission-edits.ts',
    'supabase/functions/api/handlers/community-admin-profile.ts',
    'supabase/functions/api/handlers/moderation-edit.ts',
  ];
  for (const file of files) {
    const source = await readFile(path.join(root, file), 'utf8');
    assert.match(source, /validateCategoryKind\(db,/);
  }

  const moderation = await readFile(path.join(root, 'supabase/functions/api/handlers/moderation-edit.ts'), 'utf8');
  const validationIndex = moderation.indexOf('validateCategoryKind(db, categories, proposedKind)');
  const approvalRpcIndex = moderation.indexOf('rpc("tx_review_community_edit"');
  assert.ok(validationIndex >= 0 && validationIndex < approvalRpcIndex,
    'legacy pending edits must be revalidated before the approval RPC');
});
