/** Удаление уведомлений и подписи статусов/категорий обращений поддержки. */
export default function useNotificationActions({ api, loadMe, notify, setNotesDeleting }) {
  const deleteAllNotes = async () => {
    if (!window.confirm('Удалить все уведомления?')) return;
    setNotesDeleting(true);
    try {
      const count = await api('notes_delete_all');
      await loadMe();
      notify(count ? `Удалено уведомлений: ${count}` : 'Уведомлений нет.');
    } catch (err) {
      notify(err.message || 'Не удалось удалить уведомления.');
    } finally {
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
