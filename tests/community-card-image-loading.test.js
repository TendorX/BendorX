import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('community card images load lazily while featured banner images stay eager', async () => {
  const card = await read('../src/components/CommunityCard.jsx');
  assert.match(card, /<img className="avatar" src=\{imageUrl\} alt="" loading=\{featured \? 'eager' : 'lazy'\} decoding="async" \/>/);
  assert.match(card, /const imageUrl = avatarUrl\(item\);/);
  assert.match(card, /featured-promotion-card/);
});
