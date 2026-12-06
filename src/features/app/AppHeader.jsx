import { Search, X } from 'lucide-react';

export default function AppHeader({
  openHome,
  searchOpen,
  setSearchOpen,
  query,
  setQuery,
  tab,
  setTab,
  setCategory,
  setSort,
  loadPublic,
  notify,
}) {
  const submitSearch = (event) => {
    if (event.key !== 'Enter') return;

    const value = event.currentTarget.value;
    const alreadyOnHome = tab === 'home';
    setQuery(value);
    setTab('home');
    setCategory('all');
    setSort('top');
    // When changing sections, useSectionNavigation performs the one catalog load.
    // If Home is already active, no tab transition occurs, so load directly.
    if (alreadyOnHome) {
      loadPublic({ query: value, category: 'all', sort: 'top' })
        .catch((error) => notify(error.message));
    }
    setSearchOpen(false);
  };

  return (
    <>
      <header className="topbar">
        <button className="brand" onClick={openHome} aria-label="Bendor-X — главная">
          <span className="brand-mark" aria-hidden="true"><b>B</b><i>X</i></span>
          <span className="brand-name">
            Bendor
            <span className="brand-suffix">
              <span className="brand-hyphen">-</span>
              <span className="brand-x">X</span>
            </span>
            <small>TELEGRAM DISCOVERY</small>
          </span>
        </button>
        <div className="topbar-actions">
          <button
            className="icon-button"
            onClick={() => setSearchOpen(!searchOpen)}
            aria-label="Поиск"
          >
            <Search size={18} />
          </button>
        </div>
      </header>

      {searchOpen && (
        <div className="global-search">
          <Search size={18} />
          <input
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={submitSearch}
            placeholder="Найти сообщество…"
          />
          <button onClick={() => setSearchOpen(false)} aria-label="Закрыть поиск">
            <X size={17} />
          </button>
        </div>
      )}
    </>
  );
}
