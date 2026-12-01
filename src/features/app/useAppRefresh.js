import { useCallback } from 'react';

/** Проверка доступа и первичная загрузка данных приложения. */
export default function useAppRefresh({
  api, initData, loadPublic, loadMe, loadPromotions,
  setRefreshing, setLoading, setError, setSubscription, setMe,
}) {
  return useCallback(async (quiet = false) => {
    if (quiet) setRefreshing(true); else setLoading(true);
    setError('');
    let timeoutId;
    try {
      await Promise.race([
        (async () => {
          if (!initData) {
            setSubscription({ subscribed: false, reason: 'telegram' });
            setMe(null);
            return;
          }
          const access = await api('check_subscription');
          setSubscription(access || { subscribed: false });
          if (!access?.subscribed) {
            setMe(null);
            return;
          }
          await loadPublic();
          await loadMe();
          await loadPromotions();
        })(),
        new Promise((_, reject) => {
          timeoutId = window.setTimeout(() => {
            reject(new Error('Сервер не ответил за 15 секунд. Проверь интернет и нажми «Повторить».'));
          }, 15000);
        })
      ]);
    } catch (err) {
      setSubscription({ subscribed: false, reason: 'error' });
      setError(err.message || 'Не удалось проверить подписку');
    } finally {
      if (timeoutId) window.clearTimeout(timeoutId);
      setLoading(false);
      setRefreshing(false);
    }
  }, [api, loadPublic, loadMe, loadPromotions, initData, setMe]);
}
