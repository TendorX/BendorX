import { fmt } from './format.js';
export { fmt };

export function telegramLink(username) { return `https://t.me/${String(username || '').replace(/^@/, '')}`; }

export function isTelegramDestination(raw) {
  const value = String(raw || '').trim();
  return /^(?:https?:\/\/)?(?:www\.)?(?:t\.me|telegram\.me)\/(?:[a-zA-Z0-9_]{4,32}\/?|\+[a-zA-Z0-9_-]+|joinchat\/[a-zA-Z0-9_-]+)\/?$/i.test(value);
}

export function parseTelegramLink(raw) {
  const value = String(raw || '').trim();
  const match = value.match(/^(?:https?:\/\/)?(?:www\.)?(?:t\.me|telegram\.me)\/([a-zA-Z0-9_]{4,32})\/?$/i);
  const username = value.startsWith('@') ? value.slice(1) : match?.[1];
  if (!username || !/^[a-zA-Z0-9_]{4,32}$/.test(username)) return null;
  return username.toLowerCase();
}
