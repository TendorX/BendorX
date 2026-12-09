import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('community cards are memoized and receive stable props between unrelated App updates', async () => {
  const [app, card] = await Promise.all([
    read('../src/App.jsx'),
    read('../src/components/CommunityCard.jsx'),
  ]);

  assert.match(card, /export default React\.memo\(CommunityCard\);/);
  assert.match(app, /const reloadEverything = useCallback\(async \(\) =>/);
  assert.match(app, /useMemo\(\(\) => createCommunityInteractionActions\(/);
  assert.match(app, /useMemo\(\(\) => createTelegramNavigationActions\(/);
  assert.match(app, /const avatarUrl = useCallback\(/);
  assert.match(app, /const communityCardProps = useMemo\(\(\) => \(\{/);
  assert.match(app, /onOpenCommunity: openCommunity/);
  assert.match(app, /onOpenTelegram: openTelegram/);
  assert.match(app, /onVote: changeVote/);
});
