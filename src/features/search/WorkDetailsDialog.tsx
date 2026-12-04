import { Modal } from '../../components/ui/Modal';
import type { Work } from '../../../shared/search';
import { countLabel, dates, Icon } from '../../components/ui/ui';

export function WorkDetailsDialog({ work, onClose }: { work: Work; onClose: () => void }) {
  return (
    <Modal title="作品详情" onClose={onClose}>
      <p className="detail-title">{work.title}</p><p className="subtle">{work.author ?? '作者未获取'}{work.publishedAt ? ` · ${dates.format(new Date(work.publishedAt))}` : ''}</p>
      <div className="detail-metrics"><div><small>点赞</small><strong>{countLabel(work.likes)}</strong></div><div><small>评论</small><strong>{countLabel(work.comments)}</strong></div></div>
      <h3>作品文本</h3><p className="detail-text">{work.text ?? '这条搜索结果暂未提供作品文本。'}</p>
      {work.sourceUrl && <a className="button secondary" href={work.sourceUrl} target="_blank" rel="noreferrer">在抖音查看 <Icon name="external" size={16} /></a>}
    </Modal>
  );
}
