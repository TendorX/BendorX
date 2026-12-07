import test from 'node:test';
import assert from 'node:assert/strict';

import {
  telegramLink,
  isTelegramDestination,
  parseTelegramLink,
} from '../src/utils/telegram.js';

test('telegramLink removes a leading @ from usernames', () => {
  assert.equal(telegramLink('@bendorx'), 'https://t.me/bendorx');
});

test('isTelegramDestination accepts public and invite Telegram links', () => {
  assert.equal(isTelegramDestination('https://t.me/bendorx'), true);
  assert.equal(isTelegramDestination('t.me/+AbCdEf_123'), true);
  assert.equal(isTelegramDestination('https://example.com/community'), false);
});

test('parseTelegramLink normalizes public usernames', () => {
  assert.equal(parseTelegramLink('@BendorX'), 'bendorx');
  assert.equal(parseTelegramLink('https://t.me/BendorX'), 'bendorx');
  assert.equal(parseTelegramLink('https://t.me/+AbCdEf_123'), null);
});
