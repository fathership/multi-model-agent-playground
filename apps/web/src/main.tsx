import { lazy, StrictMode, Suspense } from 'react';
import { getEdition, setServerEdition } from './edition';
import { createRoot } from 'react-dom/client';
import './styles.css';
import { Rail } from './components/Rail';
import { cx } from './components/ui';
import { StoreProvider, useStore } from './store';
import { RunPage } from './pages/RunPage';
import { TeamsPage } from './pages/TeamsPage';
import { ScenariosPage } from './pages/ScenariosPage';
import { HistoryPage } from './pages/HistoryPage';
import { ConnectionsPage } from './pages/ConnectionsPage';
import { SettingsPage } from './pages/SettingsPage';
import { accessStatus, installFetch, takeUrlCode, workshopCode } from './net';
import { WorkshopGate } from './components/WorkshopGate';

installFetch();
const urlCode = takeUrlCode();

// Şirket simülasyonu ayrı paket olarak yüklenir; Sandbox sürümünde hiç indirilmez.
const SimApp = lazy(() => import('./sim/SimApp'));

function App() {
  const s = useStore();
  const Page = { run: RunPage, teams: TeamsPage, scenarios: ScenariosPage, history: HistoryPage, connections: ConnectionsPage, settings: SettingsPage }[s.route] ?? RunPage;
  return (
    <div className="flex h-full max-md:flex-col">
      <Rail />
      <main className="min-h-0 min-w-0 flex-1 overflow-hidden">
        <Page />
      </main>
      {s.toast && (
        <div
          role="status"
          className={cx(
            'fade-up fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-full px-4 py-2 text-[13px] font-medium shadow-pop max-md:bottom-20',
            s.toast.tone === 'bad' ? 'bg-bad text-white' : 'bg-inverse text-inverse-fg',
          )}
        >
          {s.toast.text}
        </div>
      )}
    </div>
  );
}

const root = createRoot(document.getElementById('root')!);
// Workshop kodu gerekiyorsa uygulamadan önce giriş sayfası açılır (hiçbir API isteği kodsuz gitmez).
accessStatus().then(({ required, ok, edition }) => {
  setServerEdition(edition);
  const gate = required && !ok;
  // Bağlantıdaki kod yanlışsa saklanmaz; giriş sayfası kodu doldurulmuş hâlde hatayla açılır.
  if (gate && urlCode) workshopCode.clear();
  root.render(
    <StrictMode>
      {gate ? (
        <WorkshopGate initialCode={urlCode ?? ''} initialError={urlCode ? 'Bağlantıdaki kod geçersiz.' : null} />
      ) : (
        <StoreProvider>
          {getEdition() === 'sim' ? (
            <Suspense fallback={null}>
              <SimApp />
            </Suspense>
          ) : (
            <App />
          )}
        </StoreProvider>
      )}
    </StrictMode>,
  );
});
