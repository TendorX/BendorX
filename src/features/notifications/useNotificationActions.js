import { useRef } from 'react';

/** Удаление уведомлений и подписи статусов/категорий обращений поддержки. */
export default function useNotificationActions({ api, loadMe, notify, setNotesDeleting }) {
  const deleteNotesInFlightRef = useRef(false);

  const deleteAllNotes = async () => {
    if (deleteNotesInFlightRef.current || !window.confirm('Удалить все уведомления?')) return;
    deleteNotesInFlightRef.current = true;
    setNotesDeleting(true);
    try {
      const count = await api('notes_delete_all');
      await loadMe();
      notify(count ? `Удалено уведомлений: ${count}` : 'Уведомлений нет.');
    } catch (err) {
      notify(err.message || 'Не удалось удалить уведомления.');
    } finally {
      deleteNotesInFlightRef.current = false;
      setNotesDeleting(false);
    }
  };

  const supportStatusLabel = (status) => ({
    open: 'Ожидает ответа', in_progress: 'В работе', waiting_user: 'Нужен ваш ответ',
    resolved: 'Решено', closed: 'Закрыто',
  }[status] || 'Открыто');

  const supportCategoryLabel = (category) => ({
    account: 'Аккаунт и вход', community: 'Сообщества и публикации',
    payments: 'Оплата и продвижение', technical: 'Техническая проблема', other: 'Другое',
  }[category] || 'Другое');

  return { deleteAllNotes, supportStatusLabel, supportCategoryLabel };
}
