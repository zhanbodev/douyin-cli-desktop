import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import type { Source } from '../shared/search';

export const dates = new Intl.DateTimeFormat('zh-CN', { month: 'short', day: 'numeric', timeZone: 'Asia/Shanghai' });
const numbers = new Intl.NumberFormat('zh-CN');

export function Icon({ name, size = 18 }: { name: 'search' | 'arrow' | 'external' | 'close' | 'chart' | 'terminal' | 'stack' | 'settings' | 'cards' | 'chevron-left' | 'chevron-right' | 'chevron-down' | 'chevron-up' | 'check'; size?: number }) {
  const paths = {
    search: <><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4 4" /></>,
    arrow: <path d="M5 12h14m-5-5 5 5-5 5" />,
    external: <><path d="M13 5h6v6m0-6-9 9" /><path d="M17 13v5a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1h5" /></>,
    close: <path d="m6 6 12 12M18 6 6 18" />,
    chart: <path d="M4 19h16M7 15v-3m5 3V8m5 7V5" />,
    terminal: <><path d="m6 8 4 4-4 4m6 0h6" /><rect x="3" y="5" width="18" height="14" rx="3" /></>,
    stack: <><path d="m12 4 8 4.5-8 4.5-8-4.5 8-4.5Z" /><path d="m4 12.5 8 4.5 8-4.5M4 16.5l8 4.5 8-4.5" /></>,
    settings: <><path d="M5 7h14M5 12h14M5 17h14" /><path d="M9 5v4m6 1v4m-5 1v4" /></>,
    cards: <><rect x="4" y="5" width="16" height="14" rx="2" /><path d="M8 9h8m-8 4h8m-8 3h4" /></>,
    'chevron-left': <path d="m15 6-6 6 6 6" />,
    'chevron-right': <path d="m9 6 6 6-6 6" />,
    'chevron-down': <path d="m6 9 6 6 6-6" />,
    'chevron-up': <path d="m6 15 6-6 6 6" />,
    check: <path d="m5 12 4 4L19 6" />,
  };
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>;
}

export function PageHeading({ title, description, actions }: { title: string; description: string; actions?: ReactNode }) {
  return <header className="page-heading"><div><h1>{title}</h1><p>{description}</p></div>{actions}</header>;
}

export function SourceBadge({ source }: { source: Source }) {
  return <span className="source-badge" data-source={source}>{source === 'sample' ? '示例数据' : '官方抖音'}</span>;
}

export function WorkThumbnail({ source, large = false }: { source: string | null; large?: boolean }) {
  const [failed, setFailed] = useState<string | null>(null);
  const image = source && source !== failed;
  if (large && !image) return null;
  return <span className={large ? 'work-thumbnail large-thumbnail' : 'work-thumbnail'} aria-hidden="true">
    {image ? <img src={source} alt="" referrerPolicy="no-referrer" loading="lazy" onError={() => setFailed(source)} /> : <Icon name="stack" size={17} />}
  </span>;
}

export function Modal({ children, title, onClose }: { children: ReactNode; title: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => { dialog.current?.showModal(); }, []);
  return (
    <dialog ref={dialog} aria-labelledby={titleId} onCancel={(event) => { event.preventDefault(); onClose(); }} onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="modal-content">
        <div className="modal-heading"><h2 id={titleId}>{title}</h2><button type="button" className="icon-button" aria-label="关闭" onClick={onClose}><Icon name="close" /></button></div>
        {children}
      </div>
    </dialog>
  );
}

export function countLabel(count: number | null) {
  return count === null ? <span className="missing">未获取</span> : numbers.format(count);
}
