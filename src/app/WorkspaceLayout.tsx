import type { ReactNode } from 'react';
import type { Connection } from '../../shared/search';
import { Icon } from '../components/ui/ui';

export type WorkspaceView = 'search' | 'compare' | 'library' | 'settings';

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
  let connectionLabel = '查看连接状态';
  if (connection?.state === 'connected') connectionLabel = '已连接';
  else if (connection?.state === 'expired') connectionLabel = '登录已过期';
  else if (connection?.installed) connectionLabel = '待连接';
  else if (connection) connectionLabel = '未找到安装';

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
        <button type="button" className="rail-link model-link" aria-current={view === 'settings' ? 'page' : undefined} onClick={onOpenSettings}><Icon name="settings" />设置</button>
        <button type="button" className="rail-connection" onClick={onOpenLogin}>
          <Icon name="terminal" size={19} />
          <span><strong>官方抖音 CLI</strong><small>{connectionLabel}{connection?.version && ` · ${connection.version}`}</small></span>
          <i className={`status-dot ${connection?.state ?? ''}`} />
        </button>
      </aside>

      {children}
    </div>
  );
}
