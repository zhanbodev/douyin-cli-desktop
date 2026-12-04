import { useEffect, useState, type FormEvent } from 'react';
import {
  publishWindows, sortOptions, type Connection, type PublishWindow,
  type SearchRequest, type SearchResult, type Sort, type Source, type Work,
} from '../../../shared/search';
import { DataTable, type DataColumn } from '../../components/ui/DataTable';
import { InputField, SelectField } from '../../components/ui/FormFields';
import { countLabel, dates, Icon, PageHeading } from '../../components/ui/ui';
import { SourceBadge, WorkThumbnail } from '../../components/works/WorkPresentation';
import { api, ApiError } from '../../lib/api';
import { usePageQuery } from '../../lib/usePageQuery';
import { WorkDetailsDialog } from './WorkDetailsDialog';

const demoQuery: SearchRequest = { source: 'sample', keyword: '本地 AI 工具', window: 'week', sort: 'relevance' };
const examples = ['本地 AI 工具', '开源', '视频剪辑'];

interface SearchPageProps {
  hidden: boolean;
  demoEnabled: boolean | null;
  connection: Connection | null;
  onOpenLogin: (resume?: () => void) => void;
  onLoginRequired: (resume: () => void) => void;
  onCancelPendingLogin: () => void;
  onRefreshConnection: () => Promise<Connection | null>;
  onCompare: (query: SearchRequest, works: Work[]) => void;
}

function loadWorks(query: SearchRequest, cursor: string | undefined, signal: AbortSignal) {
  return api<SearchResult>('/api/search', { ...query, cursor }, 'POST', signal);
}

export function SearchPage({
  hidden, demoEnabled, connection, onOpenLogin, onLoginRequired, onCancelPendingLogin, onRefreshConnection, onCompare,
}: SearchPageProps) {
  const [keyword, setKeyword] = useState('');
  const [source, setSource] = useState<Source>('official');
  const [window, setWindow] = useState<PublishWindow>('week');
  const [sort, setSort] = useState<Sort>('relevance');
  const [searchError, setSearchError] = useState('');
  const [activeWork, setActiveWork] = useState<Work | null>(null);
  const [selectedWorks, setSelectedWorks] = useState<Work[]>([]);
  const pages = usePageQuery<SearchRequest, Work, SearchResult>(loadWorks, (error) => {
    if (!(error instanceof ApiError) || error.code !== 'LOGIN_REQUIRED') return;
    onLoginRequired(() => {
      setSource('official');
      pages.retry();
    });
  });

  function search(query: SearchRequest) {
    setSearchError('');
    setSelectedWorks([]);
    pages.first(query);
  }

  useEffect(() => {
    if (!demoEnabled) return;
    setSource('sample');
    setKeyword(demoQuery.keyword);
    search(demoQuery);
  }, [demoEnabled]);

  const connected = connection?.state === 'connected';
  const result = pages.data;
  const works = result?.items ?? [];
  const loading = pages.controls.busy;
  const highestLikes = works.reduce<number | null>((highest, work) => work.likes === null ? highest : Math.max(highest ?? 0, work.likes), null);
  const authorCount = new Set(works.flatMap((work) => work.author ? [work.author] : [])).size;

  function openLoginForSearch(query?: SearchRequest) {
    onOpenLogin(query && (() => {
      setSource('official');
      search(query);
    }));
  }

  function requestSearch(next: SearchRequest) {
    const query = { ...next, keyword: next.keyword.trim() };
    if (!query.keyword) {
      setSearchError('请输入一个关键词。');
      return;
    }
    if (query.source === 'official' && connection && connection.state === 'login-required') {
      openLoginForSearch(query);
      return;
    }
    search(query);
  }

  function changeSource(next: Source) {
    if (next === source) return;
    onCancelPendingLogin();
    setSource(next);
    setSelectedWorks([]);
    pages.reset();
    setSearchError('');
    const value = keyword.trim() || (next === 'sample' ? demoQuery.keyword : '');
    if (next === 'sample' && !keyword.trim()) setKeyword(value);
    if (value && (next === 'sample' || connected)) requestSearch({ source: next, keyword: value, window, sort });
    if (next === 'official') void onRefreshConnection();
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    requestSearch({ source, keyword, window, sort });
  }

  function selectWork(work: Work) {
    setSelectedWorks((previous) => previous.some((item) => item.id === work.id)
      ? previous.filter((item) => item.id !== work.id)
      : previous.length < 3 ? [...previous, work] : previous);
  }

  function openComparison() {
    if (!result || selectedWorks.length < 2) return;
    const { source, keyword, sort, window } = result;
    onCompare({ source, keyword, sort, window }, selectedWorks);
  }

  const selectedIds = new Set(selectedWorks.map((work) => work.id));
  const columns: DataColumn<Work>[] = [
    { id: 'select', label: '选择', align: 'center', width: '58px', render: (work) => <input className="row-checkbox" type="checkbox" aria-label={`选择作品 ${work.title}`} checked={selectedIds.has(work.id)} disabled={selectedIds.size >= 3 && !selectedIds.has(work.id)} onChange={() => selectWork(work)} /> },
    { id: 'title', label: '作品', width: '43%', render: (work) => <button type="button" className="table-title" onClick={() => setActiveWork(work)}><WorkThumbnail source={work.coverUrl} /><span>{work.title}</span></button> },
    { id: 'author', label: '作者', render: (work) => work.author ?? <span className="missing">未获取</span> },
    { id: 'published', label: '发布时间', render: (work) => work.publishedAt ? dates.format(new Date(work.publishedAt)) : <span className="missing">未获取</span> },
    { id: 'likes', label: '点赞', align: 'end', render: (work) => <div className="likes"><span>{countLabel(work.likes)}</span>{work.likes !== null && highestLikes !== null && highestLikes > 0 && <span className="bar" aria-hidden="true"><i style={{ width: `${work.likes / highestLikes * 100}%` }} /></span>}</div> },
    { id: 'comments', label: '评论', align: 'end', render: (work) => countLabel(work.comments) },
  ];

  return (
    <>
      <main className="main" hidden={hidden}>
        <PageHeading title="搜选题" description="找同类作品，看看哪些方向值得拍。" actions={<button type="button" className="button secondary connection-button" onClick={() => onOpenLogin()}><i className={connected ? 'status-dot connected' : 'status-dot'} />{connected ? '抖音已连接' : '连接抖音'}</button>} />

        <section className="search-panel" aria-label="作品搜索">
          {demoEnabled && <div className="source-switch" aria-label="数据来源">
            <button type="button" aria-pressed={source === 'sample'} onClick={() => changeSource('sample')}>示例数据</button>
            <button type="button" aria-pressed={source === 'official'} onClick={() => changeSource('official')}>官方抖音</button>
          </div>}
          <form onSubmit={submit}>
            <div className="search-fields">
              <InputField label="关键词" className="keyword-field" leadingIcon={<Icon name="search" />} maxLength={80} value={keyword} onChange={(event) => setKeyword(event.target.value)} placeholder="输入想研究的关键词" required disabled={demoEnabled === null} />
              <SelectField label="发布时间" value={window} options={publishWindows} onValueChange={(next) => { setWindow(next); if (result) requestSearch({ source, keyword, window: next, sort }); }} />
              <SelectField label="排序" value={sort} options={sortOptions} onValueChange={(next) => { setSort(next); if (result) requestSearch({ source, keyword, window, sort: next }); }} />
              <button type="submit" className="button primary" disabled={loading || demoEnabled === null}>搜索作品 <Icon name="arrow" size={17} /></button>
            </div>
          </form>
          {demoEnabled && source === 'sample' && <div className="example-row"><span>试搜</span>{examples.map((example) => <button key={example} type="button" onClick={() => { setKeyword(example); requestSearch({ source, keyword: example, window, sort }); }}>{example}</button>)}</div>}
        </section>

        <section className="results" aria-busy={loading} aria-label="搜索结果">
          {searchError && <div className="notice danger" role="alert">{searchError}</div>}
          {!loading && !result && !pages.error && !searchError && <div className="empty-state"><span className="empty-icon"><Icon name="search" size={24} /></span><h2>{demoEnabled === null ? '正在读取工作台设置' : connected ? '输入关键词开始搜索' : '连接抖音后搜索真实作品'}</h2>{demoEnabled !== null && !connected && <button type="button" className="button secondary" onClick={() => openLoginForSearch(keyword.trim() ? { source: 'official', keyword: keyword.trim(), window, sort } : undefined)}>连接抖音</button>}</div>}
          {(result || loading || Boolean(pages.error)) && <>
            <div className="results-heading"><div><h2>搜索结果</h2>{result && <p>「{result.keyword}」 · {publishWindows[result.window]} · {sortOptions[result.sort]}</p>}</div><SourceBadge source={result?.source ?? source} /></div>
            {result && works.length > 0 && <>
              <div className="stats-grid" aria-label="本次搜索样本概览">
                <div className="stat"><span className="stat-icon"><Icon name="stack" size={20} /></span><div><span>{result.total === null ? '本页作品' : '样本作品'}</span><strong>{result.total ?? works.length}<small> 条</small></strong></div></div>
                <div className="stat"><span className="stat-icon"><Icon name="chart" size={20} /></span><div><span>本页最高点赞</span><strong>{countLabel(highestLikes)}</strong></div></div>
                <div className="stat"><span className="stat-icon"><Icon name="cards" size={20} /></span><div><span>本页已识别作者</span><strong>{authorCount}<small> 位</small></strong></div></div>
              </div>
            </>}
            <DataTable label="作品搜索结果" columns={columns} rows={works} rowKey={(work) => work.id} selected={(work) => selectedIds.has(work.id)} page={pages.controls} error={pages.error} warning={result?.paginationWarning} empty={pages.controls.hasNext ? '本页没有作品。' : '没有找到作品。试试其他关键词或发布时间。'} toolbar={(works.length > 0 || selectedIds.size > 0) && <>
              <p aria-live="polite">{selectedIds.size ? `已选 ${selectedIds.size} 条 · 最多对比 3 条` : '勾选 2–3 条作品，查看并排对比。'}</p>
              <button type="button" className="button primary" disabled={selectedIds.size < 2} onClick={openComparison}>对比所选 <Icon name="arrow" size={15} /></button>
            </>} />
          </>}
        </section>
      </main>
      {activeWork && <WorkDetailsDialog work={activeWork} onClose={() => setActiveWork(null)} />}
    </>
  );
}
