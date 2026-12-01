import { useCallback } from 'react';
import { CFG, API_URL } from './supabase/client.js';

/** Создаёт авторизованный клиент запросов к API приложения. */
export default function useApiClient(initData) {
  return useCallback(async (action, payload = {}) => {
    if (!initData) throw new Error('Открой Bendor-X через Telegram, чтобы войти в аккаунт.');
    const response = await fetch(API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: CFG.anon,
        Authorization: `Bearer ${CFG.anon}`
      },
      body: JSON.stringify({ action, initData, ...payload })
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || result.message || `Ошибка сервера (${response.status})`);
    return result.data;
  }, [initData]);
}
