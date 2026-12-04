import { useEffect, useState } from 'react';
import type { PageResult } from '../../../shared/pagination';
import type { TopicCard, TopicDraft } from '../../../shared/topics';
import { api, errorText } from '../../lib/api';
import { DataTable, type DataColumn } from '../../components/ui/DataTable';
import { useToast } from '../../components/ui/Toast';
import { TopicEditor } from './TopicEditor';
import { dates, Icon, PageHeading } from '../../components/ui/ui';
import { usePageQuery } from '../../lib/usePageQuery';

function loadCards(_query: null, cursor: string | undefined, signal: AbortSignal) {
  const params = cursor ? `?${new URLSearchParams({ cursor })}` : '';
  return api<PageResult<TopicCard>>(`/api/topics/cards${params}`, undefined, 'GET', signal);
}

export function TopicLibrary({ active, onSearch }: { active: boolean; onSearch: () => void }) {
  const { notify } = useToast();
  const pages = usePageQuery(loadCards);
  const [selected, setSelected] = useState<TopicCard | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (active) pages.first(null);
  }, [active]);

  async function save() {
    if (!selected) return;
    setSaving(true);
    try {
      const next = await api<TopicCard>(`/api/topics/cards/${selected.id}`, { draft: selected.draft, references: selected.references }, 'PUT');
      setSelected(next);
      pages.first(null);
      notify({ tone: 'success', message: '选题卡已保存。' });
    } catch (error) {
      notify({ tone: 'error', message: errorText(error) });
    } finally {
      setSaving(false);
    }
  }

  function updateDraft(draft: TopicDraft) {
    setSelected((card) => card ? { ...card, draft } : card);
  }

  const columns: DataColumn<TopicCard>[] = [
    { id: 'title', label: '选题名称', render: (card) => <button className="table-title" type="button" aria-pressed={selected?.id === card.id} disabled={saving} onClick={() => setSelected(card)}>{card.draft.title}</button> },
    { id: 'updated', label: '更新日期', align: 'end', render: (card) => dates.format(new Date(card.updatedAt)) },
    { id: 'references', label: '参考作品', align: 'end', render: (card) => `${card.references.length} 条` },
  ];

  return <>
    <PageHeading title="选题库" actions={<button className="button secondary" type="button" onClick={onSearch}><Icon name="search" size={16} /> 搜选题</button>} />
    <div className="library-layout">
      <DataTable label="已保存的选题卡" columns={columns} rows={pages.data?.items ?? []} rowKey={(card) => card.id} selected={(card) => selected?.id === card.id} page={pages.controls} error={pages.error} empty="还没有选题卡。" toolbar={<h2>已保存的选题</h2>} />
      {selected ? <section className="editor-panel" aria-label="编辑已保存选题"><h2>编辑选题</h2><TopicEditor draft={selected.draft} references={selected.references} onChange={updateDraft} onSave={() => void save()} saving={saving} /></section> : <div className="empty-state"><span className="empty-icon"><Icon name="cards" size={22} /></span><h2>{pages.data?.items.length ? '选一张卡片查看' : '从对比作品开始整理选题'}</h2>{pages.data?.total === 0 && <button className="button secondary" type="button" onClick={onSearch}>去找参考作品</button>}</div>}
    </div>
  </>;
}
