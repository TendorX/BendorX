import { useEffect, useState } from 'react';

/** Состояние навигации и локальных элементов интерфейса приложения. */
export default function useAppNavigationState() {
  const [tab, setTab] = useState('home');
  const [homeExitArmed, setHomeExitArmed] = useState(false);
  const [showCatalogTopButton, setShowCatalogTopButton] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [showAllHomeCategories, setShowAllHomeCategories] = useState(false);
  const [profilePage, setProfilePage] = useState('main');

  useEffect(() => {
    // При переходе на другой раздел открываем его с начала страницы.
    window.scrollTo(0, 0);
    const updateCatalogTopButton = () => setShowCatalogTopButton(tab === 'catalog' && window.scrollY > 320);
    updateCatalogTopButton();
    window.addEventListener('scroll', updateCatalogTopButton, { passive: true });
    return () => window.removeEventListener('scroll', updateCatalogTopButton);
  }, [tab]);

  return {
    tab, setTab,
    homeExitArmed, setHomeExitArmed,
    showCatalogTopButton,
    searchOpen, setSearchOpen,
    mobileMenu, setMobileMenu,
    showAllHomeCategories, setShowAllHomeCategories,
    profilePage, setProfilePage,
  };
}
