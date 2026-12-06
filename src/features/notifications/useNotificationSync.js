import { useEffect } from 'react';

const NOTIFICATION_SYNC_INTERVAL_MS = 15_000;

/** Отметка уведомлений прочитанными и фоновая синхронизация списка заметок. */
export default function useNotificationSync({
  tab, initData, unreadNoteCount, api, notify, setMe, subscription, me,
}) {
  useEffect(() => {
    if (tab !== 'notifications' || !initData || unreadNoteCount === 0) return;
    let active = true;
    api('notes_read').then(() => {
      if (!active) return;
      const readAt = new Date().toISOString();
      setMe((current) => current ? {
        ...current,
        notes: (current.notes || []).map((note) => note.read_at ? note : { ...note, read_at: readAt })
      } : current);
    }).catch((err) => {
      if (active) notify(err.message || 'Не удалось отметить уведомления прочитанными.');
    });
    return () => { active = false; };
  }, [tab, initData, unreadNoteCount, api, notify]);

  // В фоне запросы не выполняются; при возвращении в приложение проверяем сразу.
  useEffect(() => {
    if (!initData || !subscription?.subscribed || !me) return undefined;
    let active = true;
    let busy = false;
    const syncNotes = async () => {
      if (!active || busy || document.visibilityState !== 'visible') return;
      busy = true;
      try {
        const notes = await api('notes_latest');
        if (active) {
          setMe((current) => current ? { ...current, notes: notes || [] } : current);
        }
      } catch {}
      finally { busy = false; }
    };
    const onVisible = () => { if (document.visibilityState === 'visible') syncNotes(); };
    syncNotes();
    const interval = window.setInterval(syncNotes, NOTIFICATION_SYNC_INTERVAL_MS);
    window.addEventListener('focus', onVisible);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener('focus', onVisible);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [api, initData, subscription?.subscribed, Boolean(me)]);
}
