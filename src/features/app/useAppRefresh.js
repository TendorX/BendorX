import { useCallback, useRef } from 'react';

/** Проверяет право доступа отдельно от загрузки содержимого приложения. */
export default function useAppRefresh({
  api, initData, loadPublic, loadMe, loadPromotions,
  setRefreshing, setLoading, setError, setSubscription, setMe,
}) {
  const activeRequestRef = useRef(null);

  return useCallback(async (quiet = false) => {
    const request = {};
    activeRequestRef.current = request;

    if (quiet) setRefreshing(true);
    else setLoading(true);

    setError('');
    let timeoutId;
    let accessVerified = false;

    const isCurrentRequest = () => activeRequestRef.current === request;

    try {
      await Promise.race([
        (async () => {
          if (!initData) {
            if (!isCurrentRequest()) return;
            setSubscription({ subscribed: false, reason: 'telegram' });
            setMe(null);
            return;
          }

          const access = await api('check_subscription');
          if (!isCurrentRequest()) return;

          setSubscription(access || { subscribed: false });
          if (!access?.subscribed) {
            setMe(null);
            return;
          }

          accessVerified = true;

          // Каталог и профиль — основные данные приложения. Рекламный блок
          // загружается независимо и не должен закрывать доступ при сбое.
          await Promise.all([loadPublic(), loadMe()]);
          if (!isCurrentRequest()) return;

          await loadPromotions().catch(() => {
            if (isCurrentRequest()) {
              console.warn('[APP DATA] Promotions are temporarily unavailable');
            }
          });
        })(),
        new Promise((_, reject) => {
          timeoutId = window.setTimeout(() => {
            reject(new Error('Сервер не ответил за 15 секунд. Проверь интернет и нажми «Повторить».'));
          }, 15000);
        }),
      ]);
    } catch (err) {
      // Старый или уже вытесненный запрос не должен менять состояние нового.
      if (isCurrentRequest()) {
        // Ошибка загрузки данных не означает, что Telegram-подписка отозвана.
        // Gate закрываем только если сам запрос проверки доступа не подтвердился.
        if (!accessVerified) {
          setSubscription({ subscribed: false, reason: 'error' });
        }
        setError(err.message || 'Не удалось загрузить данные приложения');
      }
    } finally {
      if (timeoutId) window.clearTimeout(timeoutId);
      if (isCurrentRequest()) {
        setLoading(false);
        setRefreshing(false);
        activeRequestRef.current = null;
      }
    }
  }, [
    api, initData, loadPublic, loadMe, loadPromotions,
    setRefreshing, setLoading, setError, setSubscription, setMe,
  ]);
}
