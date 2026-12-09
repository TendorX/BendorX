import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('voting updates the local state immediately and refreshes only the public catalog in the background', async () => {
  const [actions, app] = await Promise.all([
    read('../src/utils/communityInteractionActions.js'),
    read('../src/App.jsx'),
  ]);

  assert.match(actions, /setMe\(\(current\) =>/);
  assert.match(actions, /await api\(removingVote \? 'unvote' : 'vote'/);
  assert.match(actions, /loadPublic\(\)\.catch\(\(\) => \{\}\)/);
  assert.doesNotMatch(actions, /await reloadEverything\(/);
  assert.match(app, /notify, loadPublic,/);
});

test('opening a community starts click tracking without waiting before Telegram navigation', async () => {
  const actions = await read('../src/utils/telegramNavigationActions.js');

  assert.match(actions, /api\('click', \{ id: item\.id \}\)\.catch\(\(\) => \{\}\);\s*openTelegram\(target\);/);
  assert.doesNotMatch(actions, /await api\('click', \{ id: item\.id \}\)/);
});

test('surprise roulette starts with fewer lightweight cards and a shorter matching animation', async () => {
  const [app, home, styles] = await Promise.all([
    read('../src/App.jsx'),
    read('../src/components/HomePage.jsx'),
    read('../src/styles.css'),
  ]);

  assert.match(app, /const winnerIndex = 24;\s*const track = Array\.from\(\{ length: 30 \}/);
  assert.match(app, /}, 3300\);/);
  assert.match(home, /loading="lazy" decoding="async"/);
  assert.match(styles, /transition:transform 3\.1s cubic-bezier\(\.06,\.78,\.08,1\)/);
});
