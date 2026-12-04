import { useEffect, useState } from 'react';
import type { ModelSettings } from '../../shared/models';
import { useFormFocus } from '../components/ui/FormFields';
import { useToast } from '../components/ui/Toast';
import { DouyinLoginDialog } from '../features/connections/DouyinLoginDialog';
import { useDouyinConnection } from '../features/connections/useDouyinConnection';
import { SearchPage } from '../features/search/SearchPage';
import { SettingsPage } from '../features/settings/SettingsPage';
import { ComparisonPage, type Comparison } from '../features/topics/ComparisonPage';
import { TopicLibrary } from '../features/topics/TopicLibrary';
import { api, errorText } from '../lib/api';
import { WorkspaceLayout, type WorkspaceView } from './WorkspaceLayout';

export function App() {
  useFormFocus();
  const { notify } = useToast();
  const auth = useDouyinConnection();
  const [demoEnabled, setDemoEnabled] = useState<boolean | null>(null);
  const [view, setView] = useState<WorkspaceView>('search');
  const [comparison, setComparison] = useState<Comparison | null>(null);
  const [settings, setSettings] = useState<ModelSettings | null>(null);
  const [settingsError, setSettingsError] = useState('');
  const [settingsLoading, setSettingsLoading] = useState(false);

  useEffect(() => {
    let active = true;
    void api<{ demoEnabled: boolean }>('/api/runtime').then(({ demoEnabled: enabled }) => {
      if (active) setDemoEnabled(enabled);
    }).catch(() => { if (active) setDemoEnabled(false); });
    void refreshSettings();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (view === 'settings' && settingsError) notify({ tone: 'error', message: settingsError });
  }, [view, settingsError, notify]);

  function navigate(next: WorkspaceView) {
    setView(next);
    globalThis.scrollTo(0, 0);
  }

  async function refreshSettings() {
    setSettingsLoading(true);
    setSettingsError('');
    try {
      setSettings(await api<ModelSettings>('/api/model/settings'));
    } catch (error) {
      setSettingsError(errorText(error));
    } finally {
      setSettingsLoading(false);
    }
  }

  function openSettings() {
    if (view === 'settings') return;
    navigate('settings');
    if (!settingsLoading) void refreshSettings();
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
        onLoginRequired={auth.handleLoginError}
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
          model={settings?.active ?? null}
          onLoginRequired={auth.handleLoginError}
          onSettings={openSettings}
          onSearch={() => navigate('search')}
          onLibrary={() => navigate('library')}
        />
      </main>}
      <main className="main" hidden={view !== 'library'}>
        <TopicLibrary active={view === 'library'} onSearch={() => navigate('search')} />
      </main>

      {view === 'settings' && <main className="main">
        {settingsLoading ? <p role="status">正在读取模型设置…</p> : settingsError ? <div className="empty-state">
          <h2>暂时无法读取模型设置</h2>
          <button type="button" className="button secondary" onClick={() => void refreshSettings()}>重试</button>
        </div> : settings && <SettingsPage settings={settings} onChange={setSettings} onBack={comparison ? () => navigate('compare') : undefined} />}
      </main>}

      {auth.loginOpen && <DouyinLoginDialog demoEnabled={demoEnabled} auth={auth} />}
    </WorkspaceLayout>
  );
}
