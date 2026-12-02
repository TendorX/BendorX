import useSupportActions from '../support/useSupportActions.js';
import useNotificationActions from '../notifications/useNotificationActions.js';

/** Собирает действия поддержки и операции с уведомлениями в один feature-модуль. */
export default function useAppSupportFeatures({ support, notifications }) {
  return {
    supportActions: useSupportActions(support),
    ...useNotificationActions(notifications),
  };
}
