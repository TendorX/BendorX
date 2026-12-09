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

  const openTelegramUser = (username, userId) => {
    const cleanUsername = String(username || '').trim().replace(/^@/, '');
    if (cleanUsername) {
      const link = `https://t.me/${cleanUsername}`;
      try {
        // Hand the user profile URL to the device browser so Android can
        // resolve the t.me universal link to the installed Telegram app.
        if (tg?.openLink) tg.openLink(link);
        else if (tg?.openTelegramLink) tg.openTelegramLink(link);
        else window.open(link, '_blank', 'noopener,noreferrer');
      } catch {
        notify('Не удалось открыть Telegram-профиль. Попробуй ещё раз.');
      }
      return;
    }
    if (userId) {
      notify('У пользователя нет публичного username. Открытие профиля по Telegram ID из Mini App не поддерживается.');
      return;
    }
    notify('У отправителя нет доступной ссылки на Telegram.');
  };

  return { openTelegram, openCommunityTelegram, openTelegramUser };
}
