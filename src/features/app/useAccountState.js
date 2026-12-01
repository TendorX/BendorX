import { useEffect, useState } from 'react';

/** Состояние сессии, подписки, загрузки и системных уведомлений. */
export default function useAccountState() {
  const [me, setMe] = useState(null);
  const [subscription, setSubscription] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loaderAnimationDone, setLoaderAnimationDone] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  useEffect(() => {
    const timer = window.setTimeout(() => setLoaderAnimationDone(true), 2200);
    return () => window.clearTimeout(timer);
  }, []);

  return {
    me, setMe,
    subscription, setSubscription,
    loading, setLoading,
    loaderAnimationDone,
    refreshing, setRefreshing,
    error, setError,
    toast, setToast,
  };
}
