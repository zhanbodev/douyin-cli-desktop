import { useEffect, useState } from 'react';
import type { PageResult } from '../../../shared/pagination';
import type { TopicCard, TopicDraft } from '../../../shared/topics';
import { api, errorText } from '../../lib/api';
import { DataTable, type DataColumn } from '../../components/ui/DataTable';
import { TopicEditor } from './TopicEditor';
import { dates, Icon, PageHeading } from '../../components/ui/ui';
import { usePageQuery } from '../../lib/usePageQuery';

function loadCards(_query: null, cursor: string | undefined, signal: AbortSignal) {
  const params = cursor ? `?${new URLSearchParams({ cursor })}` : '';
  return api<PageResult<TopicCard>>(`/api/topics/cards${params}`, undefined, 'GET', signal);
}

export function TopicLibrary({ active, onSearch }: { active: boolean; onSearch: () => void }) {
  const pages = usePageQuery(loadCards);
  const [selected, setSelected] = useState<TopicCard | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState('');

  useEffect(() => {
    if (active) pages.first(null);
  }, [active]);

  async function save() {
    if (!selected) return;
    setSaving(true);
    setSaveError('');
    setSaved(false);
    try {
      const next = await api<TopicCard>(`/api/topics/cards/${selected.id}`, { draft: selected.draft, references: selected.references }, 'PUT');
      setSelected(next);
      pages.first(null);
      setSaved(true);
    } catch (error) {
      setSaveError(errorText(error));
    } finally {
      setSaving(false);
    }
  }

  function updateDraft(draft: TopicDraft) {
    setSaved(false);
    setSelected((card) => card ? { ...card, draft } : card);
  }

  const columns: DataColumn<TopicCard>[] = [
    { id: 'title', label: '选题名称', render: (card) => <button className="table-title" type="button" aria-pressed={selected?.id === card.id} disabled={saving} onClick={() => { setSelected(card); setSaved(false); setSaveError(''); }}>{card.draft.title}</button> },
    { id: 'updated', label: '更新日期', align: 'end', render: (card) => dates.format(new Date(card.updatedAt)) },
    { id: 'references', label: '参考作品', align: 'end', render: (card) => `${card.references.length} 条` },
  ];

  return <>
    <PageHeading title="选题库" description="回看、编辑和导出保存在这台电脑上的选题。" actions={<button className="button secondary" type="button" onClick={onSearch}><Icon name="search" size={16} /> 搜选题</button>} />
    <div className="library-layout">
      <DataTable label="已保存的选题卡" columns={columns} rows={pages.data?.items ?? []} rowKey={(card) => card.id} selected={(card) => selected?.id === card.id} page={pages.controls} error={pages.error} empty="还没有选题卡。" toolbar={<h2>已保存的选题</h2>} />
      {selected ? <section className="editor-panel" aria-label="编辑已保存选题"><h2>编辑选题</h2><TopicEditor draft={selected.draft} references={selected.references} onChange={updateDraft} onSave={() => void save()} saving={saving} saved={saved} saveError={saveError} /></section> : <div className="empty-state"><span className="empty-icon"><Icon name="cards" size={22} /></span><h2>{pages.data?.items.length ? '选一张卡片查看' : '从对比作品开始整理选题'}</h2>{pages.data?.total === 0 && <button className="button secondary" type="button" onClick={onSearch}>去找参考作品</button>}</div>}
    </div>
  </>;
}
