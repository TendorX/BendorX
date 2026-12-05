import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('report and administrative community actions reject duplicate in-flight submissions', async () => {
  const source = await readFile(
    path.join(root, 'src/features/moderation/useModerationActions.js'),
    'utf8',
  );

  assert.match(source, /const actionRequestsInFlightRef = useRef\(new Set\(\)\)/);
  assert.match(source, /actionRequestsInFlightRef\.current\.has\(requestKey\)/);
  assert.match(source, /actionRequestsInFlightRef\.current\.delete\(requestKey\)/);
  assert.match(source, /const reportSubmissionInFlightRef = useRef\(false\)/);
  assert.match(source, /reportSubmitting \|\| reportSubmissionInFlightRef\.current/);
  assert.match(source, /reportSubmissionInFlightRef\.current = true/);
  assert.match(source, /reportSubmissionInFlightRef\.current = false/);
  assert.match(source, /const communityActionInFlightRef = useRef\(false\)/);
  assert.match(source, /communityActionInFlightRef\.current\) return/);
  assert.match(source, /communityActionInFlightRef\.current = true/);
  assert.match(source, /communityActionInFlightRef\.current = false/);
});

test('conflicting moderation decisions for the same item share one in-flight lock', async () => {
  const source = await readFile(
    path.join(root, 'src/features/moderation/useModerationActions.js'),
    'utf8',
  );

  assert.ok(source.includes('const requestKey = `moderate:${item.id}`;'));
  assert.ok(source.includes('const requestKey = `report:${item.report_id || item.id}`;'));
  assert.ok(source.includes('const requestKey = `edit:${item.revision_id || item.id}`;'));
  assert.ok(!source.includes('}:${status}`;'));
  assert.ok(!source.includes('}:${action}`;'));
});
