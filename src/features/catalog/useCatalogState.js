import { useState } from 'react';

/** Локальное состояние каталога, поиска и рейтинга. */
export default function useCatalogState() {
  const [categories, setCategories] = useState([]);
  const [communities, setCommunities] = useState([]);
  const [catalogTotals, setCatalogTotals] = useState({ communities: 0, bots: 0 });
  const [leaderboard, setLeaderboard] = useState([]);
  const [leaderboardMetric, setLeaderboardMetric] = useState('votes');
  const [leaderboardPeriod, setLeaderboardPeriod] = useState('all');
  const [leaderboardKind, setLeaderboardKind] = useState('communities');
  const [leaderboardLoading, setLeaderboardLoading] = useState(false);
  const [media, setMedia] = useState({});
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [sort, setSort] = useState('top');
  const [catalogType, setCatalogType] = useState('communities');

  return {
    categories, setCategories,
    communities, setCommunities,
    catalogTotals, setCatalogTotals,
    leaderboard, setLeaderboard,
    leaderboardMetric, setLeaderboardMetric,
    leaderboardPeriod, setLeaderboardPeriod,
    leaderboardKind, setLeaderboardKind,
    leaderboardLoading, setLeaderboardLoading,
    media, setMedia,
    query, setQuery,
    category, setCategory,
    sort, setSort,
    catalogType, setCatalogType,
  };
}
