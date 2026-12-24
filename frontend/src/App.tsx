import { useEffect, useState } from 'react';
import { AppProvider } from './context/AppContext';
import FileUpload from './components/FileUpload';
import FilterSidebar from './components/Filters/FilterSidebar';
import MonthlyStatsPanel from './components/MonthlyStats/MonthlyStatsPanel';
import HabitsPanel from './components/Habits/HabitsPanel';
import ChartsPanel from './components/Charts/ChartsPanel';
import LanguageSwitcher from './components/LanguageSwitcher';
import ThemeSwitcher from './components/ThemeSwitcher';
import SettingsPanel from './components/SettingsPanel';
import OverviewDashboard from './components/OverviewDashboard';
import ActivityView from './components/ActivityView';
import FilterChips from './components/FilterChips';
import Tooltip from './components/Tooltip';
import { useApp } from './context/AppContext';
import { t } from './utils/translations';
import './App.css';

type ViewId = 'overview' | 'activity' | 'monthly' | 'habits' | 'charts';

function AppContent() {
  const { data, error, currentLanguage, sources, removeSource } = useApp();
  const [view, setView] = useState<ViewId>('overview');
  const [activityQuery, setActivityQuery] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 1100px)').matches : true
  );

  useEffect(() => {
    const media = window.matchMedia('(min-width: 1100px)');
    const update = () => setIsDesktop(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setFilterSheetOpen(false);
        setSettingsOpen(false);
        setFiltersOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (!data) {
      setView('overview');
      setFilterSheetOpen(false);
      setFiltersOpen(false);
    }
  }, [data]);

  const closeSheets = () => {
    setFilterSheetOpen(false);
    setSettingsOpen(false);
  };

  const filtersVisible = isDesktop ? filtersOpen : filterSheetOpen;

  const toggleFilters = () => {
    if (isDesktop) {
      setFiltersOpen(open => !open);
    } else {
      setFilterSheetOpen(open => !open);
    }
  };

  return (
    <div className="app-shell">
      <div className="app-chrome">
        <header className="top-bar">
          <div className="top-bar-brand">
            <h1>{t('appTitle', currentLanguage)}</h1>
            {data && <FileUpload compact />}
            {data && sources.length > 0 && (
              <div className="source-list">
                {sources.map(source => (
                  <span key={source.id} className="source-chip">
                    <Tooltip text={source.name} placement="bottom">
                      <span className="source-chip-name">{source.name}</span>
                    </Tooltip>
                    <Tooltip text={`${t('removeFile', currentLanguage)} ${source.name}`} placement="bottom">
                      <button
                        type="button"
                        className="source-chip-remove"
                        onClick={() => removeSource(source.id)}
                        aria-label={`${t('removeFile', currentLanguage)} ${source.name}`}
                      >
                        ×
                      </button>
                    </Tooltip>
                  </span>
                ))}
              </div>
            )}
          </div>
          <div className="top-bar-actions">
            <LanguageSwitcher />
            <ThemeSwitcher />
            <button
              type="button"
              className="ghost-btn"
              onClick={() => setSettingsOpen(true)}
            >
              {t('settings', currentLanguage)}
            </button>
          </div>
        </header>

        {data && (
          <>
            <div className="view-bar">
              <nav className="view-tabs" aria-label={t('overview', currentLanguage)}>
                <button
                  type="button"
                  className={`tab-btn ${view === 'overview' ? 'active' : ''}`}
                  onClick={() => setView('overview')}
                >
                  {t('overview', currentLanguage)}
                </button>
                <button
                  type="button"
                  className={`tab-btn ${view === 'activity' ? 'active' : ''}`}
                  onClick={() => setView('activity')}
                >
                  {t('activity', currentLanguage)}
                </button>
                <button
                  type="button"
                  className={`tab-btn ${view === 'monthly' ? 'active' : ''}`}
                  onClick={() => setView('monthly')}
                >
                  {t('monthly', currentLanguage)}
                </button>
                <button
                  type="button"
                  className={`tab-btn ${view === 'habits' ? 'active' : ''}`}
                  onClick={() => setView('habits')}
                >
                  {t('habits', currentLanguage)}
                </button>
                <button
                  type="button"
                  className={`tab-btn ${view === 'charts' ? 'active' : ''}`}
                  onClick={() => setView('charts')}
                >
                  {t('charts', currentLanguage)}
                </button>
              </nav>
            </div>
            <FilterChips filtersOpen={filtersVisible} onToggleFilters={toggleFilters} />
          </>
        )}
      </div>

      <div className="app-body">
        {data && isDesktop && filtersOpen && (
          <FilterSidebar />
        )}

        <main className="main-panel">
          {!data && (
            <div className="empty-state">
              <p>{t('emptyHint', currentLanguage)}</p>
              <FileUpload />
              <p className="empty-hint">{t('csvHint', currentLanguage)}</p>
            </div>
          )}

          {error && (
            <div id="error" className="error">
              {t(error, currentLanguage)}
            </div>
          )}

          {data && view === 'overview' && (
            <OverviewDashboard onShowActivity={() => setView('activity')} />
          )}
          {data && view === 'activity' && (
            <ActivityView query={activityQuery} onQueryChange={setActivityQuery} />
          )}
          {data && view === 'monthly' && <MonthlyStatsPanel />}
          {data && view === 'habits' && <HabitsPanel />}
          {data && view === 'charts' && (
            <ChartsPanel
              onShowActivity={() => setView('activity')}
              onActivityQuery={setActivityQuery}
            />
          )}
        </main>
      </div>

      {(filterSheetOpen || settingsOpen) && (
        <div className="overlay" onClick={closeSheets} />
      )}

      {data && !isDesktop && filterSheetOpen && (
        <FilterSidebar variant="sheet" onClose={() => setFilterSheetOpen(false)} />
      )}

      {settingsOpen && <SettingsPanel onClose={() => setSettingsOpen(false)} />}
    </div>
  );
}

function App() {
  return (
    <AppProvider>
      <AppContent />
    </AppProvider>
  );
}

export default App;
