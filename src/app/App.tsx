import { useEffect, useState } from 'react';
import type { ModelSettings as Settings } from '../../shared/topics';
import { useFormFocus } from '../components/ui/FormFields';
import { DouyinLoginDialog } from '../features/connections/DouyinLoginDialog';
import { ModelSettings } from '../features/connections/ModelSettings';
import { useDouyinConnection } from '../features/connections/useDouyinConnection';
import { SearchPage } from '../features/search/SearchPage';
import { ComparisonPage, type Comparison } from '../features/topics/ComparisonPage';
import { TopicLibrary } from '../features/topics/TopicLibrary';
import { api } from '../lib/api';
import { WorkspaceLayout, type WorkspaceView } from './WorkspaceLayout';

export function App() {
  useFormFocus();
  const auth = useDouyinConnection();
  const [demoEnabled, setDemoEnabled] = useState<boolean | null>(null);
  const [view, setView] = useState<WorkspaceView>('search');
  const [comparison, setComparison] = useState<Comparison | null>(null);
  const [settings, setSettings] = useState<Settings>({ configured: false });
  const [settingsOpen, setSettingsOpen] = useState(false);

  useEffect(() => {
    let active = true;
    void api<{ demoEnabled: boolean }>('/api/runtime').then(({ demoEnabled: enabled }) => {
      if (active) setDemoEnabled(enabled);
    }).catch(() => { if (active) setDemoEnabled(false); });
    void api<Settings>('/api/model/settings').then(setSettings).catch(() => {});
    return () => { active = false; };
  }, []);

  function navigate(next: WorkspaceView) {
    setView(next);
    globalThis.scrollTo(0, 0);
  }

  function openSettings() {
    setSettingsOpen(true);
  }

  return (
    <WorkspaceLayout
      view={view}
      canCompare={Boolean(comparison)}
      connection={auth.connection}
      onNavigate={navigate}
      onOpenSettings={openSettings}
      onOpenLogin={() => auth.openLogin()}
    >
      <SearchPage
        hidden={view !== 'search'}
        demoEnabled={demoEnabled}
        connection={auth.connection}
        onOpenLogin={auth.openLogin}
        onLoginRequired={auth.requireLogin}
        onCancelPendingLogin={auth.cancelPendingLogin}
        onRefreshConnection={auth.refreshConnection}
        onCompare={(query, works) => {
          setComparison({ query, works });
          navigate('compare');
        }}
      />

      {comparison && <main className="main" hidden={view !== 'compare'}>
        <ComparisonPage
          key={JSON.stringify([comparison.query.source, comparison.query.keyword, comparison.query.window, comparison.works.map(({ id }) => id).sort()])}
          comparison={comparison}
          settings={settings}
          onSettings={openSettings}
          onSearch={() => navigate('search')}
          onLibrary={() => navigate('library')}
        />
      </main>}
      <main className="main" hidden={view !== 'library'}>
        <TopicLibrary active={view === 'library'} onSearch={() => navigate('search')} />
      </main>

      {settingsOpen && <ModelSettings settings={settings} onChange={setSettings} onClose={() => setSettingsOpen(false)} />}

      {auth.loginOpen && <DouyinLoginDialog demoEnabled={demoEnabled} auth={auth} />}
    </WorkspaceLayout>
  );
}
