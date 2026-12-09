import { telegramLink } from './telegram.js';

export function createTelegramNavigationActions({ tg, notify, api, initData }) {
  const openTelegram = (target) => {
    const value = String(target || '').trim();
    if (!value) return notify('У сообщества нет доступной ссылки Telegram.');
    const isWebLink = value.startsWith('https://') || value.startsWith('http://');
    const isTelegramDomain = value.startsWith('t.me/') || value.startsWith('telegram.me/');
    const link = isWebLink ? value : isTelegramDomain ? 'https://' + value : telegramLink(value);
    if (tg?.openTelegramLink) tg.openTelegramLink(link);
    else window.open(link, '_blank', 'noopener,noreferrer');
  };

  const openCommunityTelegram = async (item) => {
    const target = item?.link || item?.username;
    if (!target) return notify('У сообщества нет доступной ссылки Telegram.');
    try { if (initData) await api('click', { id: item.id }); } catch {}
    openTelegram(target);
  };

  const openTelegramUser = (userId) => {
    const targetId = Number(userId);
    if (!Number.isSafeInteger(targetId) || targetId <= 0) {
      notify('Не удалось определить Telegram ID автора обращения.');
      return;
    }
    const profileLink = 'https://t.me/user?id=' + encodeURIComponent(String(targetId));
    if (tg?.openTelegramLink) tg.openTelegramLink(profileLink);
    else window.open(profileLink, '_blank', 'noopener,noreferrer');
  };

  return { openTelegram, openCommunityTelegram, openTelegramUser };
}
