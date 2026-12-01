import useNotificationSync from '../notifications/useNotificationSync.js';
import useTelegramActions from '../telegram/useTelegramActions.js';

/** Синхронизирует уведомления и подключает Telegram-действия после подготовки данных экранов. */
export default function useAppPostViewServices({
  api, initData, tg, notify, tab, unreadNoteCount, coreState, subscription, me,
}) {
  useNotificationSync({
    tab, initData, unreadNoteCount, api, notify,
    setMe: coreState.setMe, subscription, me,
  });
  return useTelegramActions({ api, initData, tg, notify });
}
