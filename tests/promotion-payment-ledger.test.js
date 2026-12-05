import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => readFile(path.join(root, file), 'utf8');
const readLedger = () => read('supabase/migrations/20261202084205_durable_promotion_payment_ledger.sql');
const readMigration = async (suffix) => {
  const files = await readdir(path.join(root, 'supabase/migrations'));
  const file = files.find((name) => name.endsWith(`_${suffix}.sql`));
  assert.ok(file, `missing migration ending with _${suffix}.sql`);
  return read(`supabase/migrations/${file}`);
};
const readHardening = async () => {
  try {
    return await read('supabase/patches/harden_telegram_stars_payment_ledger.sql');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return readMigration('harden_telegram_stars_payment_ledger');
  }
};

test('payment ledger is independent of community and promotion foreign-key deletion', async () => {
  const sql = await readLedger();
  const ledger = sql.slice(
    sql.indexOf('CREATE TABLE IF NOT EXISTS private.promotion_payment_ledger'),
    sql.indexOf('CREATE INDEX IF NOT EXISTS promotion_payment_ledger_state_created_idx'),
  );
  assert.match(sql, /CREATE SCHEMA IF NOT EXISTS private/);
  assert.doesNotMatch(ledger, /REFERENCES\s+public\.(communities|promotions)/i);
  assert.match(ledger, /invoice_payload text NOT NULL UNIQUE/);
  assert.match(ledger, /telegram_payment_charge_id text UNIQUE/);
  assert.match(sql, /REVOKE ALL ON SCHEMA private FROM PUBLIC, anon, authenticated, service_role/);
  assert.doesNotMatch(sql, /GRANT USAGE ON SCHEMA private TO service_role/i);
  assert.match(sql, /GRANT EXECUTE ON FUNCTION public\.tx_promotion_payment_success[\s\S]*TO service_role/);
  assert.match(sql, /notify pgrst, 'reload schema'[\s\S]*commit;/i);
});

test('invoice creation and ledger reservation are committed in one database function', async () => {
  const sql = await readLedger();
  const create = sql.slice(
    sql.indexOf('CREATE OR REPLACE FUNCTION public.tx_promotion_payment_create'),
    sql.indexOf('CREATE OR REPLACE FUNCTION public.tx_promotion_payment_invoice_failed'),
  );
  assert.ok(create.indexOf('INSERT INTO public.promotions') < create.indexOf('INSERT INTO private.promotion_payment_ledger'));
  assert.match(create, /FOR UPDATE/);
  assert.match(create, /status = 'approved' AND deleted_at IS NULL/);
  assert.match(create, /p_duration_days = 1 AND p_stars_amount = 50/);
  assert.match(create, /p_duration_days = 3 AND p_stars_amount = 120/);
  assert.match(create, /p_duration_days = 7 AND p_stars_amount = 250/);
});

test('successful payment is journaled before checking whether promotion can still activate', async () => {
  const sql = await readHardening();
  const settle = sql.slice(sql.indexOf('CREATE OR REPLACE FUNCTION public.tx_promotion_payment_success'));
  assert.ok(settle.indexOf('INSERT INTO private.promotion_payment_events') < settle.indexOf('SELECT * INTO v_ledger'));
  assert.ok(settle.indexOf('SET telegram_payment_charge_id = p_charge_id') < settle.indexOf('SELECT * INTO v_promotion'));
  assert.match(settle, /payment_state = 'refund_pending'/);
  assert.match(settle, /v_promotion\.expires_at <= now\(\)/);
  assert.match(settle, /v_community\.status <> 'approved'/);
  assert.match(settle, /v_promotion\.id IS NOT NULL AND v_promotion\.status = 'pending'[\s\S]*?UPDATE public\.promotions[\s\S]*?SET status = 'failed'/);
  assert.match(settle, /community must not keep a paid reservation[\s\S]*?UPDATE public\.promotions[\s\S]*?SET status = 'failed'/);
  for (const table of ['promotion_payment_ledger', 'promotion_payment_events', 'promotion_payment_outbox']) {
    assert.match(sql, new RegExp(`ALTER TABLE private\\.${table} ENABLE ROW LEVEL SECURITY`));
  }
  assert.ok(settle.indexOf('FROM public.communities') < settle.indexOf('FROM public.promotions'));
  assert.match(settle, /Lock the parent community before its promotion row/);
  assert.match(settle, /detail = 'ledger_entry_missing'/);
  assert.match(settle, /detail = 'charge_id_conflict'/);
  const conflict = settle.slice(settle.indexOf("IF v_ledger.telegram_payment_charge_id IS NOT NULL THEN"), settle.indexOf("  BEGIN\n    UPDATE private.promotion_payment_ledger"));
  assert.match(conflict, /SET conflicting_charge_id = p_charge_id/);
  assert.doesNotMatch(conflict, /SET payment_state = 'review_required'/);
  assert.match(conflict, /RETURN jsonb_build_object\('state', 'review_required', 'reason', 'charge_id_conflict'\)/);
});

test('API invoice path uses the atomic RPC instead of a direct promotions insert', async () => {
  const source = await read('supabase/functions/api/handlers/promotions-public.ts');
  const handler = source.slice(source.indexOf('case "promotion_invoice"'));
  assert.match(handler, /tx_promotion_payment_create/);
  assert.match(handler, /tx_promotion_payment_invoice_failed/);
  assert.doesNotMatch(handler, /db\.from\("promotions"\)\.insert/);
});

test('Telegram successful_payment delegates to the durable settlement RPC', async () => {
  const source = await read('supabase/functions/bot-webhook/payments.ts');
  const handler = source.slice(source.indexOf('export async function handleSuccessfulPayment'));
  assert.match(handler, /rpc\/tx_promotion_payment_success/);
  assert.match(handler, /p_charge_id: chargeId/);
  assert.match(handler, /state === "refund_pending" \|\| state === "refund_in_progress"/);
  assert.match(handler, /await processPromotionRefunds\(token\)/);
  assert.match(handler, /state === "review_required"/);
  assert.doesNotMatch(handler, /promotions\?invoice_payload=/);
});


test('promotion activation creates durable notification jobs with leased retry RPCs', async () => {
  const sql = await readLedger();
  const hardening = await readHardening();
  const settle = hardening.slice(sql.indexOf('CREATE OR REPLACE FUNCTION public.tx_promotion_payment_success'));
  const activated = settle.indexOf("SET payment_state = 'activated'");
  assert.ok(activated >= 0);
  assert.ok(settle.indexOf("'buyer_promotion_activated'") > activated);
  assert.ok(settle.indexOf("'admin_promotion_activated'") > activated);
  assert.ok(sql.includes('CREATE TABLE IF NOT EXISTS private.promotion_payment_outbox'));
  assert.ok(sql.includes('FOR UPDATE SKIP LOCKED'));
  assert.ok(sql.includes('tx_promotion_outbox_claim'));
  assert.ok(sql.includes('tx_promotion_outbox_sent'));
  assert.ok(sql.includes('tx_promotion_outbox_failed'));
  assert.ok(sql.includes('ON CONFLICT (event_key) DO NOTHING'));
  assert.ok(sql.includes('GRANT EXECUTE ON FUNCTION public.tx_promotion_payment_create'));
  assert.ok(sql.includes('GRANT EXECUTE ON FUNCTION public.tx_promotion_payment_invoice_failed'));
});

test('payment webhook drains the outbox instead of sending notifications inline', async () => {
  const source = await read('supabase/functions/bot-webhook/payments.ts');
  const handler = source.slice(source.indexOf('export async function handleSuccessfulPayment'));
  assert.ok(source.includes('async function drainPromotionOutbox'));
  assert.ok(source.includes('rpc/tx_promotion_outbox_claim'));
  assert.ok(source.includes('rpc/tx_promotion_outbox_sent'));
  assert.ok(source.includes('rpc/tx_promotion_outbox_failed'));
  assert.match(source, /rpc\/tx_promotion_outbox_claim", "POST", \{ p_limit: 20, p_lease_seconds: 600 \}/, "outbox lease must cover sequential delivery of a full batch");
  assert.ok(source.includes('p_buyer_chat_id: buyerChatId'));
  assert.ok(handler.includes('await drainPromotionOutbox(token)'));
  assert.ok(!handler.includes('telegram(token, "sendMessage"'));
});

test('refund queue issues a single refund attempt and recovery leases only reconcile history', async () => {
  const sql = await readLedger();
  const claim = sql.slice(sql.indexOf('CREATE OR REPLACE FUNCTION public.tx_promotion_refund_claim'));
  assert.ok(claim.includes("picked.previous_state = 'refund_pending' THEN 1 ELSE 0"));
  assert.ok(claim.includes("(picked.previous_state = 'refund_in_progress')"));
  assert.ok(claim.includes("l.payment_state = 'refund_in_progress' AND l.refund_lease_until <= now()"));
  const finish = sql.slice(sql.indexOf('CREATE OR REPLACE FUNCTION public.tx_promotion_refund_finish'));
  assert.ok(finish.includes("p_result NOT IN ('refunded', 'refund_unknown')"));
  assert.ok(finish.includes("'buyer_promotion_refunded'"));
  const source = await read('supabase/functions/bot-webhook/payments.ts');
  assert.ok(source.includes('refundStarPayment'));
  assert.ok(source.includes('getStarTransactions'));
  assert.ok(source.includes('claim.reconcile_only === true'));
  const refundWorker = source.slice(source.indexOf('export async function processPromotionRefunds'), source.indexOf('export async function drainPromotionOutbox'));
  const recoveryBranch = refundWorker.slice(refundWorker.indexOf('if (claim.reconcile_only === true)'), refundWorker.indexOf('} else {'));
  assert.ok(recoveryBranch.includes('findRefundInStarHistory'));
  assert.doesNotMatch(recoveryBranch, /refundStarPayment/);
  const firstAttemptBranch = refundWorker.slice(refundWorker.indexOf('} else {'));
  assert.match(firstAttemptBranch, /refundStarPayment/);
  assert.match(refundWorker, /p_lease_token: claim\.lease_token/);
  assert.ok(source.includes('rpc/tx_promotion_refund_finish'));
  assert.ok(source.includes('result = "refund_unknown"'));
});
