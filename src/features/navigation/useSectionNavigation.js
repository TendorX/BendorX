import { useEffect, useRef } from 'react';

/** Переходы между главной и каталогом с единым сбросом фильтров. */
export default function useSectionNavigation({ tab, query, catalogType, loadPublic, notify, setTab, setQuery, setCategory, setSort, setCatalogType }) {
  const previousTabRef = useRef(tab);

  const openHome = () => {
    const alreadyOnHome = tab === 'home';
    setTab('home');
    setQuery('');
    setCategory('all');
    setSort('top');
    // When already on Home, tab does not change and the effect below will not run.
    // On a real section transition, the effect owns the single catalog refresh.
    if (alreadyOnHome) {
      loadPublic({ query: '', category: 'all', sort: 'top' }).catch((err) => notify(err.message));
    }
  };

  const openCategories = () => {
    setTab('catalog');
    setCatalogType('communities');
    setQuery('');
    setCategory('all');
    setSort('top');
    loadPublic({ query: '', category: 'all', sort: 'top', kind: 'community' });
  };

  // Initial catalog loading belongs to the app refresh flow. This effect handles
  // only transitions back to Home, preventing a duplicate first load and duplicate
  // requests when openHome changes the tab.
  useEffect(() => {
    const previousTab = previousTabRef.current;
    previousTabRef.current = tab;
    if (previousTab === tab || tab !== 'home') return;
    loadPublic({ query, category: 'all', sort: 'top' }).catch((err) => notify(err.message));
  }, [tab]);
  return { openHome, openCategories };
}
