import { ArrowUp, LoaderCircle } from 'lucide-react';

export default function AppStatusOverlays({
  tab,
  showCatalogTopButton,
  toast,
  refreshing,
}) {
  return (
    <>
      {tab === 'catalog' && showCatalogTopButton && (
        <button
          type="button"
          className="catalog-scroll-top"
          aria-label="Вернуться к категориям"
          title="Наверх к категориям"
          onClick={() => document.querySelector('.categories-picker-head')
            ?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
        >
          <ArrowUp size={21} />
        </button>
      )}
      {toast && <div className="toast-message">{toast}</div>}
      {refreshing && (
        <div className="refresh-indicator">
          <LoaderCircle className="spin" size={15} /> Обновляем данные
        </div>
      )}
      <footer className="footer-note">Bendor-X · Каталог Telegram-сообществ</footer>
    </>
  );
}
