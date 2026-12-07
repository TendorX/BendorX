import { telegramLink } from '../../utils/telegram.js';

/** Открытие внешних сайтов, Telegram-сообществ и пользовательских профилей. */
export default function useTelegramActions({ api, initData, tg, notify }) {
  const openExternalSite = (url) => {
    const value = String(url || '').trim();
    if (!/^https:\/\//i.test(value)) return notify('Ссылка на сайт недоступна или некорректна.');
    if (tg?.openLink) tg.openLink(value);
    else window.open(value, '_blank', 'noopener,noreferrer');
  };

  const openTelegram = (target) => {
    const value = String(target || '').trim();
    if (!value) return notify('У сообщества нет доступной ссылки Telegram.');
    const link = /^(?:https?:\/\/)?(?:www\.)?(?:t\.me|telegram\.me)\//i.test(value)
      ? (/^https?:\/\//i.test(value) ? value : 'https://' + value.replace(/^\/\//, ''))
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
    if (username) {
      openTelegram(username);
      return;
    }
    if (userId) {
      window.location.href = `tg://user?id=${encodeURIComponent(String(userId))}`;
      return;
    }
    notify('У отправителя нет доступной ссылки на Telegram-профиль.');
  };

  return { openExternalSite, openTelegram, openCommunityTelegram, openTelegramUser };
}
