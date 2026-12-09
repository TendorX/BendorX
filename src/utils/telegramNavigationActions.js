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

  const openTelegramUser = async (username, userId, ticketId) => {
    const cleanUsername = String(username || '').trim().replace(/^@/, '');
    if (cleanUsername) {
      const link = 'https://t.me/' + cleanUsername;
      try {
        // t.me links must use Telegram's dedicated Mini App method.
        if (tg?.openTelegramLink) tg.openTelegramLink(link);
        else window.open(link, '_blank', 'noopener,noreferrer');
      } catch {
        notify('Не удалось открыть Telegram-профиль. Попробуй ещё раз.');
      }
      return;
    }
    if (userId && ticketId) {
      try {
        await api('support_admin_contact', { ticket_id: ticketId });
        notify('Ссылка на профиль отправлена в чат администрации. Открой её там, чтобы перейти к автору обращения.');
      } catch (error) {
        notify(error?.message || 'Не удалось отправить ссылку на профиль в чат администрации.');
      }
      return;
    }
    if (userId) {
      notify('Не удалось определить обращение для отправки ссылки на профиль.');
      return;
    }
    notify('У отправителя нет доступной ссылки на Telegram.');
  };

  return { openTelegram, openCommunityTelegram, openTelegramUser };
}
