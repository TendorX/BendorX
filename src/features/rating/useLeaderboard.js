import { useCallback, useState } from 'react';

/**
 * Состояние и загрузка таблицы рейтинга.
 * Запрос остаётся прямым вызовом существующего Supabase RPC tx_leaderboard.
 */
export default function useLeaderboard(supabase) {
  const [leaderboard, setLeaderboard] = useState([]);
  const [leaderboardMetric, setLeaderboardMetric] = useState('votes');
  const [leaderboardPeriod, setLeaderboardPeriod] = useState('all');
  const [leaderboardKind, setLeaderboardKind] = useState('communities');
  const [leaderboardLoading, setLeaderboardLoading] = useState(false);

  const loadLeaderboard = useCallback(async (opts = {}) => {
    if (!supabase) throw new Error('Не найдена конфигурация Supabase. Проверь config.js.');
    const metric = opts.metric || leaderboardMetric;
    const period = opts.period || leaderboardPeriod;
    const kind = opts.kind || leaderboardKind;
    setLeaderboardLoading(true);
    try {
      const { data, error: leaderboardError } = await supabase.rpc('tx_leaderboard', {
        p_metric: metric,
        p_period: period,
        p_limit: 10,
        p_kind: kind
      });
      if (leaderboardError) throw leaderboardError;
      setLeaderboard(data || []);
    } finally {
      setLeaderboardLoading(false);
    }
  }, [supabase, leaderboardMetric, leaderboardPeriod, leaderboardKind]);

  return {
    leaderboard,
    setLeaderboard,
    leaderboardMetric,
    setLeaderboardMetric,
    leaderboardPeriod,
    setLeaderboardPeriod,
    leaderboardKind,
    setLeaderboardKind,
    leaderboardLoading,
    loadLeaderboard,
  };
}
