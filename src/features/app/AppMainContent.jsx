import { RefreshCw } from 'lucide-react';
import { BootLoader } from '../../components/common/AppOverlays.jsx';

export default function AppMainContent({
  error,
  refresh,
  appContent,
  loading,
  loaderAnimationDone,
}) {
  return (
    <main className="main-content">
      {error && (
        <div className="error-banner">
          <span>{error}</span>
          <button onClick={() => refresh()}>
            <RefreshCw size={15} /> Повторить
          </button>
        </div>
      )}
      {appContent}
      {(loading || !loaderAnimationDone) && <BootLoader />}
    </main>
  );
}
