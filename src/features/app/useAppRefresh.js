import { useCallback } from 'react';

/** Проверяет право доступа отдельно от загрузки содержимого приложения. */
export default function useAppRefresh({
  api, initData, loadPublic, loadMe, loadPromotions,
  setRefreshing, setLoading, setError, setSubscription, setMe,
}) {
  return useCallback(async (quiet = false) => {
    if (quiet) setRefreshing(true);
    else setLoading(true);

    setError('');
    let timeoutId;
    let accessVerified = false;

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

          accessVerified = true;

          // Каталог и профиль — основные данные приложения. Рекламный блок
          // загружается независимо и не должен закрывать доступ при сбое.
          await Promise.all([loadPublic(), loadMe()]);
          await loadPromotions().catch(() => {
            console.warn('[APP DATA] Promotions are temporarily unavailable');
          });
        })(),
        new Promise((_, reject) => {
          timeoutId = window.setTimeout(() => {
            reject(new Error('Сервер не ответил за 15 секунд. Проверь интернет и нажми «Повторить».'));
          }, 15000);
        }),
      ]);
    } catch (err) {
      // Ошибка загрузки данных не означает, что Telegram-подписка отозвана.
      // Gate закрываем только если сам запрос проверки доступа не подтвердился.
      if (!accessVerified) {
        setSubscription({ subscribed: false, reason: 'error' });
      }
      setError(err.message || 'Не удалось загрузить данные приложения');
    } finally {
      if (timeoutId) window.clearTimeout(timeoutId);
      setLoading(false);
      setRefreshing(false);
    }
  }, [
    api, initData, loadPublic, loadMe, loadPromotions,
    setRefreshing, setLoading, setError, setSubscription, setMe,
  ]);
}
