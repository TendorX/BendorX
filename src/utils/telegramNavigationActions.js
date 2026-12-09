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

  const openCommunityTelegram = (item) => {
    const target = item?.link || item?.username;
    if (!target) return notify('У сообщества нет доступной ссылки Telegram.');
    // Не ждём статистику клика: Telegram открывается сразу после нажатия.
    if (initData && item?.id) api('click', { id: item.id }).catch(() => {});
    openTelegram(target);
  };

  const openTelegramUser = (userId) => {
    const targetId = Number(userId);
    if (!Number.isSafeInteger(targetId) || targetId <= 0) {
      notify('Не удалось определить Telegram ID пользователя.');
      return;
    }
    const profileLink = 'https://t.me/user?id=' + encodeURIComponent(String(targetId));
    if (tg?.openTelegramLink) tg.openTelegramLink(profileLink);
    else window.open(profileLink, '_blank', 'noopener,noreferrer');
  };

  const requestSupportAuthorContact = async (userId, ticketId) => {
    const targetId = Number(userId);
    const targetTicketId = Number(ticketId);
    if (!Number.isSafeInteger(targetId) || targetId <= 0
        || !Number.isSafeInteger(targetTicketId) || targetTicketId <= 0) {
      notify('Не удалось определить автора или номер обращения для связи.');
      return;
    }
    try {
      await api('support_admin_contact', { ticket_id: targetTicketId });
      notify('Ссылка отправлена в чат администрации. Открой сообщение бота и нажми «Открыть профиль автора».');
    } catch (error) {
      notify(error?.message || 'Не удалось отправить ссылку на профиль автора.');
    }
  };

  return { openTelegram, openCommunityTelegram, openTelegramUser, requestSupportAuthorContact };
}
