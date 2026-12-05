import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('admin community detail requests cannot overwrite a newer selection', async () => {
  const source = await readFile(
    path.join(root, 'src/features/admin/useCommunityAdminActions.js'),
    'utf8',
  );

  assert.match(source, /const adminInsightsRequestIdRef = useRef\(0\)/);
  assert.match(source, /const publicationStatsRequestIdRef = useRef\(0\)/);
  assert.match(source, /if \(requestId === adminInsightsRequestIdRef\.current\) setAdminInsights\(result\)/);
  assert.match(source, /if \(requestId === adminInsightsRequestIdRef\.current\) setAdminInsightsLoading\(false\)/);
  assert.match(source, /if \(requestId === publicationStatsRequestIdRef\.current\) setPublicationStats\(result\)/);
  assert.match(source, /if \(requestId === publicationStatsRequestIdRef\.current\) setPublicationStatsLoading\(false\)/);
});
