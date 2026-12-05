import { Home, List, Plus, Trophy, Users } from 'lucide-react';

const NAV_ITEMS = [
  ['home', Home, 'Главная'],
  ['catalog', List, 'Категории'],
  ['add', Plus, 'Добавить'],
  ['rating', Trophy, 'Рейтинг'],
  ['profile', Users, 'Профиль'],
];

export default function AppBottomNavigation({
  tab,
  mobileMenu,
  setMobileMenu,
  setSelectedQueueItem,
  setReportActionItem,
  setCommunityAction,
  openHome,
  openCategories,
  setTab,
}) {
  const isActive = (id) => (
    tab === id
    || (id === 'profile' && (
      tab.startsWith('profile-')
      || tab === 'publication-detail'
      || tab === 'support'
      || tab === 'suggestions'
      || tab === 'category-subscriptions'
    ))
  );

  const handleNavigation = (id) => {
    setSelectedQueueItem(null);
    setReportActionItem(null);
    setCommunityAction(null);

    if (id === 'home') openHome();
    else if (id === 'catalog') openCategories();
    else if (id === 'profile') setTab('profile');
    else setTab(id);

    setMobileMenu(false);
  };

  const activeIndex = Math.max(0, NAV_ITEMS.findIndex(([id]) => isActive(id)));

  return (
    <nav
      className={`bottom-nav ${mobileMenu ? 'nav-open' : ''}`}
      style={{ '--nav-index': activeIndex }}
      aria-label="Основная навигация"
    >
      <span className="nav-active-indicator" aria-hidden="true" />
      {NAV_ITEMS.map(([id, Icon, label]) => {
        const active = isActive(id);
        return (
          <button
            key={id}
            type="button"
            className={`nav-${id} ${active ? 'active' : ''} ${id === 'add' ? 'add-nav' : ''}`}
            aria-label={label}
            aria-current={active ? 'page' : undefined}
            onClick={() => handleNavigation(id)}
          >
            <span className="nav-icon-wrap">
              <Icon
                className="nav-icon"
                size={id === 'add' ? 22 : id === 'catalog' ? 20 : 19}
                strokeWidth={id === 'catalog' ? 2.8 : 2}
              />
            </span>
            <small>{label}</small>
          </button>
        );
      })}
    </nav>
  );
}
