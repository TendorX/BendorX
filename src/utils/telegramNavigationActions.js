import { telegramLink } from './telegram.js';

export function createTelegramNavigationActions({ tg, notify, api, initData }) {
  const openTelegram = (target) => {
    const value = String(target || '').trim();
    if (!value) return notify('У сообщества нет доступной ссылки Telegram.');
    const link = /^(?:https?:\\/\\/)?(?:www\\.)?(?:t\\.me|telegram\\.me)\\//i.test(value)
      ? (/^https?:\\/\\//i.test(value) ? value : 'https://' + value.replace(/^\\/\\//, ''))
      : telegramLink(value);
    if (tg?.openTelegramLink) tg.openTelegramLink(link);
    else window.open(link, '_blank', 'noopener,noreferrer');
  };

  const openCommunityTelegram = async (item) => {
    const target = item?.link || item?.username;
    if (!target) return notify('У сообщества нет доступной ссылки Telegram.');
    try { if (initData) await api('click', { id: item.id }); } catch {}
    openTelegram(target);
  };

  const openTelegramUser = (username, userId) => {
    const cleanUsername = String(username || '').trim().replace(/^@/, '');
    if (cleanUsername) {
      openTelegram(cleanUsername);
      return;
    }
    if (userId) {
      const deepLink = `tg://user?id=${encodeURIComponent(String(userId))}`;
      // window.open позволяет Telegram перехватить tg:// ссылку, не заменяя
      // страницу Mini App, как это происходило при присваивании location.href.
      const opened = window.open(deepLink, '_blank');
      if (!opened) notify('Не удалось открыть Telegram. У автора нет username — попробуй связаться с ним по Telegram ID вручную.');
      return;
    }
    notify('У отправителя нет доступной ссылки на Telegram.');
  };

  return { openTelegram, openCommunityTelegram, openTelegramUser };
}
