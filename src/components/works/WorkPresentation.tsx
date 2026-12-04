import { useState } from 'react';
import type { Source } from '../../../shared/search';
import { Icon } from '../ui/ui';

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
