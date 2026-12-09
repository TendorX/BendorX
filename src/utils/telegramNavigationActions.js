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

  const openTelegramUser = async (_username, userId, ticketId) => {
    if (userId && ticketId) {
      try {
        await api('support_admin_contact', { ticket_id: ticketId });
        notify('Запрос на связь отправлен в чат администрации. Открой сообщение бота и нажми «Открыть профиль автора».');
      } catch (error) {
        notify(error?.message || 'Не удалось отправить запрос на связь с автором обращения.');
      }
      return;
    }
    notify('Не удалось определить автора или номер обращения для связи.');
  };

  return { openTelegram, openCommunityTelegram, openTelegramUser };
}
