import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('all remaining admin community RPCs lock the staff profile before business rows', async () => {
  const migration = await readFile(
    path.join(root, 'supabase/migrations/20261201210000_lock_staff_authorization_admin_actions.sql'),
    'utf8',
  );

  const names = [
    'tx_admin_delete_with_reason',
    'tx_admin_freeze_with_reason',
    'tx_admin_purge_with_reason',
    'tx_admin_restore_with_reason',
    'tx_resolve_report',
    'tx_review_community_edit',
  ];

  for (const name of names) {
    const start = migration.indexOf(`CREATE OR REPLACE FUNCTION public.${name}(`);
    assert.notEqual(start, -1, `${name} must be replaced by the hardening migration`);

    const next = migration.indexOf('CREATE OR REPLACE FUNCTION public.', start + 1);
    const body = migration.slice(start, next === -1 ? undefined : next);

    assert.match(
      body,
      /from public\.profiles(?: p)?[\s\S]*where (?:p\.)?tid = p_actor[\s\S]*and (?:p\.)?role in \('master_admin','admin','moderator'\)[\s\S]*and not (?:p\.)?banned[\s\S]*for update/i,
      `${name} must validate and lock the actor profile in one statement`,
    );

    const actorLock = body.indexOf('for update');
    const businessLock = Math.min(
      ...['from public.communities', 'from public.community_reports', 'from public.community_edit_revisions']
        .map((needle) => {
          const index = body.indexOf(needle);
          return index === -1 ? Number.POSITIVE_INFINITY : index;
        }),
    );
    assert.ok(actorLock < businessLock, `${name} must lock the actor before business rows`);
    assert.match(body, /security definer/i);
    assert.match(body, /set search_path to ''/i);
    assert.match(body, /if not found then[\s\S]*using errcode = 'TX403'/i);
  }
});
