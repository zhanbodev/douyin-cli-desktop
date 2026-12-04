import type { ReactNode } from 'react';
import type { Connection } from '../../shared/search';
import { Icon } from '../components/ui/ui';

export type WorkspaceView = 'search' | 'compare' | 'library';

interface WorkspaceLayoutProps {
  children: ReactNode;
  view: WorkspaceView;
  canCompare: boolean;
  connection: Connection | null;
  onNavigate: (view: WorkspaceView) => void;
  onOpenSettings: () => void;
  onOpenLogin: () => void;
}

export function WorkspaceLayout({ children, view, canCompare, connection, onNavigate, onOpenSettings, onOpenLogin }: WorkspaceLayoutProps) {
  const connected = connection?.state === 'connected';

  return (
    <div className="workspace">
      <aside className="rail" aria-label="工作区">
        <div className="brand">
          <img className="brand-mark" src="/icons/workbench-192.png" width="40" height="40" alt="" />
          <div><strong>创作者工作台</strong><small>抖音 CLI</small></div>
        </div>
        <nav className="rail-section" aria-label="工作台导航">
          <button className="rail-link" type="button" aria-current={view === 'search' ? 'page' : undefined} onClick={() => onNavigate('search')}><Icon name="search" />搜选题</button>
          <button className="rail-link" type="button" aria-current={view === 'compare' ? 'page' : undefined} onClick={() => onNavigate('compare')} disabled={!canCompare}><Icon name="stack" />作品对比</button>
          <button className="rail-link" type="button" aria-current={view === 'library' ? 'page' : undefined} onClick={() => onNavigate('library')}><Icon name="cards" />选题库</button>
        </nav>
        <button type="button" className="rail-link model-link" onClick={onOpenSettings}><Icon name="settings" />模型设置</button>
        <button type="button" className="rail-connection" onClick={onOpenLogin}><Icon name="terminal" size={19} /><span><strong>官方抖音 CLI</strong><small>{connected ? `已连接${connection?.version ? ` · ${connection.version}` : ''}` : connection?.installed ? `待连接${connection.version ? ` · ${connection.version}` : ''}` : connection ? '未找到安装' : '查看连接状态'}</small></span><i className={connected ? 'status-dot connected' : 'status-dot'} /></button>
      </aside>

      {children}
    </div>
  );
}
