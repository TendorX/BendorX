import { useEffect } from 'react';
import { telegramLink, parseTelegramLink, isTelegramDestination } from '../../utils/telegram.js';

/** Рулетка случайного сообщества с автоматическим открытием Telegram-ссылки. */
export default function useSurpriseDiscovery({
  surpriseCommunities, surpriseState, setSurpriseState,
  surpriseWindowRef, surpriseWinnerRef, surprisePopupRef,
  tg, initData, api, notify,
}) {
  const startSurprise = () => {
    if (surpriseState.phase !== 'idle') return;
    if (!surpriseCommunities.length) return notify('Пока нет сообществ с доступной ссылкой Telegram.');
    if (!tg?.openTelegramLink) {
      try { surprisePopupRef.current = window.open('about:blank', '_blank'); }
      catch { surprisePopupRef.current = null; }
    }
    const winner = surpriseCommunities[Math.floor(Math.random() * surpriseCommunities.length)];
    const winnerIndex = 35;
    const track = Array.from({ length: 42 }, () => surpriseCommunities[Math.floor(Math.random() * surpriseCommunities.length)]);
    track[winnerIndex] = winner;
    setSurpriseState({ phase: 'spinning', item: winner, track, winnerIndex, animate: false, stopOffset: 0 });
  };

  useEffect(() => {
    if (surpriseState.phase !== 'spinning' || !surpriseState.item) return undefined;
    const frame = window.requestAnimationFrame(() => {
      const viewport = surpriseWindowRef.current;
      const winner = surpriseWinnerRef.current;
      if (!viewport || !winner) return;
      const viewportRect = viewport.getBoundingClientRect();
      const winnerRect = winner.getBoundingClientRect();
      const stopOffset = winnerRect.left + winnerRect.width / 2 - viewportRect.left - viewportRect.width / 2;
      setSurpriseState((current) => current.phase === 'spinning' ? { ...current, animate: true, stopOffset } : current);
    });
    const reveal = window.setTimeout(() => {
      setSurpriseState((current) => current.phase === 'spinning' ? { ...current, phase: 'revealed', animate: true } : current);
    }, 4500);
    return () => { window.cancelAnimationFrame(frame); window.clearTimeout(reveal); };
  }, [surpriseState.phase, surpriseState.item]);

  useEffect(() => {
    if (surpriseState.phase !== 'revealed' || !surpriseState.item) return undefined;
    const timer = window.setTimeout(() => {
      const item = surpriseState.track?.[surpriseState.winnerIndex] || surpriseState.item;
      const telegramTarget = (isTelegramDestination(item?.link) ? item.link : parseTelegramLink(item?.link)) || item?.username;
      if (initData && item?.id) api('click', { id: item.id }).catch(() => {});
      if (telegramTarget) {
        const value = String(telegramTarget).trim();
        const lowerValue = value.toLowerCase();
        const isTelegramUrl = lowerValue.startsWith('t.me/') || lowerValue.startsWith('telegram.me/') || lowerValue.startsWith('www.t.me/') || lowerValue.startsWith('www.telegram.me/');
        const link = value.startsWith('https://') || value.startsWith('http://') ? value
          : value.startsWith('//') ? 'https:' + value
          : isTelegramUrl ? 'https://' + value
          : telegramLink(value);
        if (tg?.openTelegramLink) {
          try { tg.openTelegramLink(link); }
          catch {
            if (surprisePopupRef.current && !surprisePopupRef.current.closed) surprisePopupRef.current.location.replace(link);
            else window.location.href = link;
          }
        } else if (surprisePopupRef.current && !surprisePopupRef.current.closed) {
          surprisePopupRef.current.location.replace(link);
        } else {
          window.location.href = link;
        }
      } else {
        if (surprisePopupRef.current && !surprisePopupRef.current.closed) surprisePopupRef.current.close();
        notify('У выбранного сообщества нет доступной ссылки Telegram.');
      }
      surprisePopupRef.current = null;
      setSurpriseState({ phase: 'idle', item: null, preview: null });
    }, 120);
    return () => window.clearTimeout(timer);
  }, [surpriseState.phase, surpriseState.item, initData]);

  return { startSurprise };
}
