import { useEffect } from 'react';

/** Переходы между главной и каталогом с единым сбросом фильтров. */
export default function useSectionNavigation({ tab, query, loadPublic, notify, setTab, setQuery, setCategory, setSort }) {
  const openHome = () => {
    setTab('home');
    setQuery('');
    setCategory('all');
    setSort('top');
    loadPublic({ query: '', category: 'all', sort: 'top' });
  };

  const openCategories = () => {
    setTab('catalog');
    setQuery('');
    setCategory('all');
    setSort('top');
    loadPublic({ query: '', category: 'all', sort: 'top' });
  };

  // При возврате на главную загружаем полный каталог, не сохраняя фильтр категорий.
  useEffect(() => {
    if (tab !== 'home') return;
    loadPublic({ query, category: 'all', sort: 'top' }).catch((err) => notify(err.message));
  }, [tab]);
  return { openHome, openCategories };
}
