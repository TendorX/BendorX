import { useRef } from 'react';

/** Действия пользователя в центре уведомлений. */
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

  return { deleteAllNotes };
}
