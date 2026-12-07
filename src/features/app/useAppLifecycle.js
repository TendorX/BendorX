import { useEffect } from 'react';

/** Эффекты запуска приложения, фонового обновления и загрузки разделов. */
export default function useAppLifecycle({
  tg, refresh, initData, loadPromotions, details, setDetails, tab,
  loadAdmin, isStaff, me, loadStaff, loadLeaderboard, notify, loadSupportTickets,
}) {
  useEffect(() => {
    try {
      tg?.ready?.();
      tg?.expand?.();
      tg?.setHeaderColor?.('#111318');
      tg?.setBackgroundColor?.('#111318');
    } catch {}
    refresh();
  }, []);

  useEffect(() => {
    if (!initData) return;
    const refreshVisiblePromotion = () => {
      if (document.visibilityState === 'visible') loadPromotions().catch(() => {});
    };
    const timer = window.setInterval(refreshVisiblePromotion, 15000);
    window.addEventListener('focus', refreshVisiblePromotion);
    document.addEventListener('visibilitychange', refreshVisiblePromotion);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', refreshVisiblePromotion);
      document.removeEventListener('visibilitychange', refreshVisiblePromotion);
    };
  }, [initData, loadPromotions]);

  // Prevent Telegram Mini App from treating modal scroll gestures as app-dismiss swipes.
  useEffect(() => {
    if (!details) return;
    try { tg?.disableVerticalSwipes?.(); } catch {}
    return () => {
      try { tg?.enableVerticalSwipes?.(); } catch {}
    };
  }, [Boolean(details)]);

  // Close the community details card whenever the user navigates to another section.
  useEffect(() => {
    setDetails(null);
  }, [tab]);

  useEffect(() => {
    // Always notify the loader about role changes: it invalidates pending admin
    // requests when the current account no longer has staff permissions.
    // Staff data is only needed on the admin screen. Still call the loader for
    // non-staff accounts so it invalidates any request started before a role change.
    if (!isStaff || tab === 'admin') {
      loadAdmin().catch((err) => notify(err.message));
    }
    // Calling loadStaff for non-master accounts invalidates pending staff list/search
    // responses without issuing a privileged request.
    if (me?.role === 'master_admin' && tab === 'admin') {
      loadStaff().catch((err) => notify(err.message));
    } else if (me?.role !== 'master_admin') {
      loadStaff().catch((err) => notify(err.message));
    }
  }, [isStaff, me?.role, tab, loadAdmin, loadStaff, notify]);

  useEffect(() => {
    if (tab === 'rating') loadLeaderboard().catch((err) => notify(err.message));
    if (tab === 'support') loadSupportTickets().catch((err) => notify(err.message));
  }, [tab, loadLeaderboard, loadSupportTickets, notify]);
}
