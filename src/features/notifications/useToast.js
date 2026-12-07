import { useCallback } from 'react';

/** Единая функция показа коротких системных сообщений. */
export default function useToast(setToast) {
  return useCallback((message) => {
    setToast(message);
    window.clearTimeout(useToast.timer);
    useToast.timer = window.setTimeout(() => setToast(''), 2600);
  }, [setToast]);
}
