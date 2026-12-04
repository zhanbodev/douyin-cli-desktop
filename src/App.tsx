import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  publishWindows, sortOptions, type Connection, type LoginResult, type PublishWindow,
  type SearchRequest, type SearchResult, type Sort, type Source, type Work,
} from '../shared/search';
import type { ModelSettings as Settings } from '../shared/topics';
import { api, ApiError, errorText } from './api';
import { ComparisonPage, type Comparison } from './ComparisonPage';
import { DataTable, type DataColumn } from './DataTable';
import { InputField, SelectField, useFormFocus } from './FormFields';
import { ModelSettings } from './ModelSettings';
import { TopicLibrary } from './TopicLibrary';
import { countLabel, dates, Icon, Modal, PageHeading, SourceBadge, WorkThumbnail } from './ui';
import { usePageQuery } from './usePageQuery';

const demoQuery: SearchRequest = { source: 'sample', keyword: '本地 AI 工具', window: 'week', sort: 'relevance' };
const examples = ['本地 AI 工具', '开源', '视频剪辑'];
type View = 'search' | 'compare' | 'library';
type ResumeSearch = SearchRequest | 'retry-page';

function loadWorks(query: SearchRequest, cursor: string | undefined, signal: AbortSignal) {
  return api<SearchResult>('/api/search', { ...query, cursor }, 'POST', signal);
}

export function App() {
  useFormFocus();
  const [demoEnabled, setDemoEnabled] = useState<boolean | null>(null);
  const [keyword, setKeyword] = useState('');
  const [source, setSource] = useState<Source>('official');
  const [window, setWindow] = useState<PublishWindow>('week');
  const [sort, setSort] = useState<Sort>('relevance');
  const [searchError, setSearchError] = useState('');
  const [connection, setConnection] = useState<Connection | null>(null);
  const [loginOpen, setLoginOpen] = useState(false);
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [qr, setQr] = useState<Extract<LoginResult, { status: 'pending' }> | null>(null);
  const [retryAt, setRetryAt] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [activeWork, setActiveWork] = useState<Work | null>(null);
  const [view, setView] = useState<View>('search');
  const [selectedWorks, setSelectedWorks] = useState<Work[]>([]);
  const [comparison, setComparison] = useState<Comparison | null>(null);
  const [settings, setSettings] = useState<Settings>({ configured: false });
  const [settingsOpen, setSettingsOpen] = useState(false);
  const resumeSearch = useRef<ResumeSearch | null>(null);
  const pages = usePageQuery<SearchRequest, Work, SearchResult>(loadWorks, (error) => {
    if (!(error instanceof ApiError) || error.code !== 'LOGIN_REQUIRED') return;
    setConnection((previous) => ({ installed: true, version: previous?.version ?? null, state: 'login-required' }));
    resumeSearch.current = 'retry-page';
    setQr(null);
    setLoginError('');
    setLoginOpen(true);
  });

  async function refreshConnection() {
    try {
      return await api<Connection>('/api/connection').then((info) => { setConnection(info); return info; });
    } catch {
      setConnection(null);
      return null;
    }
  }

  function search(query: SearchRequest) {
    setSearchError('');
    setSelectedWorks([]);
    pages.first(query);
  }

  useEffect(() => {
    void refreshConnection();
    let active = true;
    void api<{ demoEnabled: boolean }>('/api/runtime').then(({ demoEnabled: enabled }) => {
      if (!active) return;
      setDemoEnabled(enabled);
      if (!enabled) return;
      setSource('sample');
      setKeyword(demoQuery.keyword);
      search(demoQuery);
    }).catch(() => { if (active) setDemoEnabled(false); });
    void api<Settings>('/api/model/settings').then(setSettings).catch(() => {});
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!qr) return;
    const timer = globalThis.setInterval(() => setNow(Date.now()), 1000);
    return () => globalThis.clearInterval(timer);
  }, [qr]);

  const connected = connection?.state === 'connected';
  const result = pages.data;
  const works = result?.items ?? [];
  const loading = pages.controls.busy;
  const highestLikes = works.reduce<number | null>((highest, work) => work.likes === null ? highest : Math.max(highest ?? 0, work.likes), null);
  const authorCount = new Set(works.flatMap((work) => work.author ? [work.author] : [])).size;
  const waitSeconds = Math.max(0, Math.ceil((retryAt - now) / 1000));
  const qrExpired = Boolean(qr?.expiresAt && Date.parse(qr.expiresAt) <= now);

  function openLogin(query?: SearchRequest) {
    if (query) resumeSearch.current = query;
    setLoginError('');
    setLoginOpen(true);
    void refreshConnection().then((info) => {
      if (!query || info?.state !== 'connected' || resumeSearch.current !== query) return;
      resumeSearch.current = null;
      setLoginOpen(false);
      search(query);
    });
  }

  function requestSearch(next: SearchRequest) {
    const query = { ...next, keyword: next.keyword.trim() };
    if (!query.keyword) {
      setSearchError('请输入一个关键词。');
      return;
    }
    if (query.source === 'official' && connection && connection.state === 'login-required') {
      openLogin(query);
      return;
    }
    search(query);
  }

  function changeSource(next: Source) {
    if (next === source) return;
    resumeSearch.current = null;
    setSource(next);
    setSelectedWorks([]);
    pages.reset();
    setSearchError('');
    const value = keyword.trim() || (next === 'sample' ? demoQuery.keyword : '');
    if (next === 'sample' && !keyword.trim()) setKeyword(value);
    if (value && (next === 'sample' || connected)) requestSearch({ source: next, keyword: value, window, sort });
    if (next === 'official') void refreshConnection();
  }

  async function login(action: 'start' | 'complete') {
    setLoginBusy(true);
    setLoginError('');
    if (action === 'start') setQr(null);
    try {
      const response = await api<LoginResult>(`/api/auth/${action}`, {});
      if (response.status === 'pending') {
        setQr(response);
        const checkedAt = Date.now();
        setNow(checkedAt);
        setRetryAt(action === 'start' ? 0 : checkedAt + response.retryAfterSeconds * 1000);
        if (action === 'complete') setLoginError('抖音还在等待扫码确认，请稍后再检查。');
        return;
      }
      setQr(null);
      setConnection((previous) => ({ installed: true, version: previous?.version ?? null, state: 'connected' }));
      setLoginOpen(false);
      const scheduled = resumeSearch.current;
      resumeSearch.current = null;
      if (scheduled) {
        setSource('official');
        if (scheduled === 'retry-page') pages.retry();
        else search(scheduled);
      }
    } catch (error) {
      if (error instanceof ApiError && error.code === 'QR_EXPIRED') setQr(null);
      setLoginError(errorText(error));
    } finally {
      setLoginBusy(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    requestSearch({ source, keyword, window, sort });
  }

  function navigate(next: View) {
    setView(next);
    globalThis.scrollTo(0, 0);
  }

  function selectWork(work: Work) {
    setSelectedWorks((previous) => previous.some((item) => item.id === work.id)
      ? previous.filter((item) => item.id !== work.id)
      : previous.length < 3 ? [...previous, work] : previous);
  }

  function openComparison() {
    if (!result || selectedWorks.length < 2) return;
    const { source, keyword, sort, window } = result;
    setComparison({ query: { source, keyword, sort, window }, works: selectedWorks });
    navigate('compare');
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
    <div className="workspace">
      <aside className="rail" aria-label="工作区">
        <div className="brand">
          <img className="brand-mark" src="/icons/workbench-192.png" width="40" height="40" alt="" />
          <div><strong>创作者工作台</strong><small>抖音 CLI</small></div>
        </div>
        <nav className="rail-section" aria-label="工作台导航">
          <button className="rail-link" type="button" aria-current={view === 'search' ? 'page' : undefined} onClick={() => navigate('search')}><Icon name="search" />搜选题</button>
          <button className="rail-link" type="button" aria-current={view === 'compare' ? 'page' : undefined} onClick={() => navigate('compare')} disabled={!comparison}><Icon name="stack" />作品对比</button>
          <button className="rail-link" type="button" aria-current={view === 'library' ? 'page' : undefined} onClick={() => navigate('library')}><Icon name="cards" />选题库</button>
        </nav>
        <button type="button" className="rail-link model-link" onClick={() => setSettingsOpen(true)}><Icon name="settings" />模型设置</button>
        <button type="button" className="rail-connection" onClick={() => openLogin()}><Icon name="terminal" size={19} /><span><strong>官方抖音 CLI</strong><small>{connected ? `已连接${connection?.version ? ` · ${connection.version}` : ''}` : connection?.installed ? `待连接${connection.version ? ` · ${connection.version}` : ''}` : connection ? '未找到安装' : '查看连接状态'}</small></span><i className={connected ? 'status-dot connected' : 'status-dot'} /></button>
      </aside>

      <main className="main" hidden={view !== 'search'}>
        <PageHeading title="搜选题" description="找同类作品，看看哪些方向值得拍。" actions={<button type="button" className="button secondary connection-button" onClick={() => openLogin()}><i className={connected ? 'status-dot connected' : 'status-dot'} />{connected ? '抖音已连接' : '连接抖音'}</button>} />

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
          {!loading && !result && !pages.error && !searchError && <div className="empty-state"><span className="empty-icon"><Icon name="search" size={24} /></span><h2>{demoEnabled === null ? '正在读取工作台设置' : connected ? '输入关键词开始搜索' : '连接抖音后搜索真实作品'}</h2>{demoEnabled !== null && !connected && <button type="button" className="button secondary" onClick={() => openLogin(keyword.trim() ? { source: 'official', keyword: keyword.trim(), window, sort } : undefined)}>连接抖音</button>}</div>}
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

      {comparison && <main className="main" hidden={view !== 'compare'}><ComparisonPage
        key={JSON.stringify([comparison.query.source, comparison.query.keyword, comparison.query.window, comparison.works.map(({ id }) => id).sort()])}
        comparison={comparison} settings={settings} onSettings={() => setSettingsOpen(true)} onSearch={() => navigate('search')} onLibrary={() => navigate('library')} />
      </main>}
      <main className="main" hidden={view !== 'library'}><TopicLibrary active={view === 'library'} onSearch={() => navigate('search')} /></main>

      {settingsOpen && <ModelSettings settings={settings} onChange={setSettings} onClose={() => setSettingsOpen(false)} />}

      {activeWork && <Modal title="作品详情" onClose={() => setActiveWork(null)}>
        <p className="detail-title">{activeWork.title}</p><p className="subtle">{activeWork.author ?? '作者未获取'}{activeWork.publishedAt ? ` · ${dates.format(new Date(activeWork.publishedAt))}` : ''}</p>
        <div className="detail-metrics"><div><small>点赞</small><strong>{countLabel(activeWork.likes)}</strong></div><div><small>评论</small><strong>{countLabel(activeWork.comments)}</strong></div></div>
        <h3>作品文本</h3><p className="detail-text">{activeWork.text ?? '这条搜索结果暂未提供作品文本。'}</p>
        {activeWork.sourceUrl && <a className="button secondary" href={activeWork.sourceUrl} target="_blank" rel="noreferrer">在抖音查看 <Icon name="external" size={16} /></a>}
      </Modal>}

      {loginOpen && <Modal title="连接官方抖音" onClose={() => { if (!loginBusy) setLoginOpen(false); }}>
        {connected ? <p className="notice connected-notice">已连接抖音{connection?.version ? ` · 官方 CLI ${connection.version}` : ''}。{demoEnabled ? '切换到「官方抖音」即可搜索。' : '输入关键词即可搜索。'}</p> : connection?.installed === false ? <>
          <p className="subtle">安装官方抖音 CLI 后刷新连接状态。{demoEnabled && '你也可以先用示例数据体验。'}</p>
          <div className="modal-actions"><a className="button secondary" href="https://lf-aihub.douyinpic.com/obj/developer/douyin-open-cli/douyin-open-cli-installation-guide.md" target="_blank" rel="noreferrer">官方安装指南 <Icon name="external" size={15} /></a><button className="button secondary" type="button" onClick={() => void refreshConnection()}>刷新状态</button></div>
        </> : <>
          <p className="subtle">用抖音 App 扫码并确认授权。官方 CLI 会展示本次授权范围。 <a href="https://lf3-cdn-tos.draftstatic.com/obj/ies-hotsoon-draft/microapp/86028a46-aa98-44d8-96eb-7b6add11cbe9.html" target="_blank" rel="noreferrer">接口使用说明</a></p>
          {qr && !qrExpired && <div className="qr-block"><img src={qr.qrUrl} alt="抖音登录二维码" width="208" height="208" /><p>扫码确认后，点击下方按钮。</p></div>}
          {qrExpired && <p className="notice danger">二维码已过期，请重新获取。</p>}
          {loginError && <p className="notice danger" role="alert">{loginError}</p>}
          {qr && !qrExpired ? <button className="button primary" type="button" disabled={loginBusy || waitSeconds > 0} onClick={() => void login('complete')}>{loginBusy ? '正在检查…' : waitSeconds > 0 ? `${waitSeconds} 秒后再检查` : '我已扫码确认'}</button> : <button className="button primary" type="button" disabled={loginBusy} onClick={() => void login('start')}>{loginBusy ? '正在连接…' : '获取扫码二维码'}</button>}
        </>}
      </Modal>}
    </div>
  );
}
