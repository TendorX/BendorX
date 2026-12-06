import { useCallback, useRef } from 'react';
import { normalizeCatalogTotals } from './catalogCounts.js';

/**
 * Загрузка публичного каталога и рейтинга.
 *
 * Хук отвечает только за получение данных и обновление соответствующих списков.
 * Навигация, фильтры и отображение страниц остаются в корневом координаторе.
 */
export default function useCatalogData({
  supabase,
  tab,
  catalogType,
  query,
  category,
  sort,
  leaderboardMetric,
  leaderboardPeriod,
  leaderboardKind,
  setCategories,
  setCommunities,
  setCatalogTotals,
  setMedia,
  setLeaderboard,
  setLeaderboardLoading,
}) {
  const publicRequestIdRef = useRef(0);
  const leaderboardRequestIdRef = useRef(0);

  const loadPublic = useCallback(async (opts = {}) => {
    if (!supabase) {
      throw new Error('Не найдена конфигурация Supabase. Проверь config.js.');
    }

    const requestId = ++publicRequestIdRef.current;
    const searchQuery = opts.query ?? query;
    const selectedCategory = opts.category ?? category;
    const order = opts.sort ?? sort;
    const kind = opts.kind ?? (tab === 'catalog' ? (catalogType === 'bots' ? 'bot' : 'community') : null);
    const shouldLoadTotals = !searchQuery.trim() && selectedCategory === 'all';

    const [categoriesResult, catalogResult, mediaResult, totalsResult] = await Promise.all([
      supabase.rpc('tx_categories'),
      supabase.rpc('tx_catalog', {
        p_q: searchQuery.trim() || null,
        p_cat: selectedCategory === 'all' ? null : Number(selectedCategory),
        p_sort: order,
        p_limit: 1000,
        p_kind: kind,
      }),
      supabase.rpc('tx_media'),
      shouldLoadTotals
        ? supabase.rpc('tx_catalog_counts')
        : Promise.resolve({ data: null, error: null }),
    ]);

    // Более старый запрос не должен перезаписывать результат нового выбора.
    if (requestId !== publicRequestIdRef.current) return;

    if (categoriesResult.error) throw categoriesResult.error;
    if (catalogResult.error) throw catalogResult.error;
    if (totalsResult.error) throw totalsResult.error;

    setCategories(categoriesResult.data || []);
    setCommunities(catalogResult.data || []);
    if (shouldLoadTotals) setCatalogTotals(normalizeCatalogTotals(totalsResult.data));

    const mediaMap = {};
    (mediaResult.data || []).forEach((item) => {
      mediaMap[item.id] = item.avatar_path;
    });
    setMedia(mediaMap);
  }, [supabase, tab, catalogType, query, category, sort, setCategories, setCommunities, setCatalogTotals, setMedia]);

  const loadLeaderboard = useCallback(async (opts = {}) => {
    if (!supabase) {
      throw new Error('Не найдена конфигурация Supabase. Проверь config.js.');
    }

    const requestId = ++leaderboardRequestIdRef.current;
    const metric = opts.metric || leaderboardMetric;
    const period = opts.period || leaderboardPeriod;
    const kind = opts.kind || leaderboardKind;

    setLeaderboardLoading(true);
    try {
      const { data, error } = await supabase.rpc('tx_leaderboard', {
        p_metric: metric,
        p_period: period,
        p_limit: 10,
        p_kind: kind,
      });

      if (requestId !== leaderboardRequestIdRef.current) return;
      if (error) throw error;
      setLeaderboard(data || []);
    } catch (err) {
      // Ошибка устаревшего запроса не должна перекрывать результат нового выбора.
      if (requestId === leaderboardRequestIdRef.current) throw err;
    } finally {
      // Только последний запрос управляет состоянием индикатора загрузки.
      if (requestId === leaderboardRequestIdRef.current) setLeaderboardLoading(false);
    }
  }, [supabase, leaderboardMetric, leaderboardPeriod, leaderboardKind, setLeaderboard, setLeaderboardLoading]);

  return { loadPublic, loadLeaderboard };
}
