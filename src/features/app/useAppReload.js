import { useCallback } from 'react';

/** Перезагружает публичный каталог и доступные данные текущего пользователя. */
export default function useAppReload({ loadPublic, initData, loadMe, isStaff, loadAdmin }) {
  return useCallback(async () => {
    await loadPublic();
    if (initData) await loadMe();
    if (isStaff) await loadAdmin();
  }, [loadPublic, initData, loadMe, isStaff, loadAdmin]);
}
