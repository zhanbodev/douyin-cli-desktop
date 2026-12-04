import { useState } from 'react';
import { modelProviders, type ModelProfile } from '../../../shared/models';
import type { SearchRequest, Work } from '../../../shared/search';
import { blankDraft, type AnalysisEvidence, type AnalysisRequest, type AnalysisResult, type TopicCard, type TopicDraft, type TopicReference } from '../../../shared/topics';
import { api, errorText } from '../../lib/api';
import { TopicEditor } from './TopicEditor';
import { useToast } from '../../components/ui/Toast';
import { countLabel, dates, Icon, PageHeading } from '../../components/ui/ui';
import { SourceBadge, WorkThumbnail } from '../../components/works/WorkPresentation';

export interface Comparison {
  query: SearchRequest;
  works: Work[];
}

interface Props {
  comparison: Comparison;
  model: ModelProfile | null;
  onLoginRequired: (error: unknown, resume: () => void) => boolean;
  onSettings: () => void;
  onSearch: () => void;
  onLibrary: () => void;
}

export function ComparisonPage({ comparison, model, onLoginRequired, onSettings, onSearch, onLibrary }: Props) {
  const { notify } = useToast();
  const [works, setWorks] = useState(comparison.works);
  const [readingText, setReadingText] = useState<Record<string, boolean>>({});
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [evidenceOpen, setEvidenceOpen] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [draft, setDraft] = useState<TopicDraft | null>(null);
  const [draftId] = useState(() => crypto.randomUUID());
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const { query } = comparison;
  const isSample = query.source === 'sample';
  const references: TopicReference[] = works.map((work) => ({ id: work.id, title: work.title.slice(0, 1000), source: query.source, url: work.sourceUrl }));

  async function readText(work: Work) {
    setReadingText((previous) => ({ ...previous, [work.id]: true }));
    try {
      const answer = await api<{ text: string | null }>('/api/works/text', { id: work.id });
      setWorks((previous) => previous.map((item) => item.id === work.id ? { ...item, text: answer.text } : item));
      notify(answer.text
        ? { tone: 'success', message: '作品文本已读取。' }
        : { tone: 'info', message: '官方 CLI 暂未返回作品文本。' });
    } catch (error) {
      if (!onLoginRequired(error, () => void readText(work))) notify({ tone: 'error', message: errorText(error) });
    } finally {
      setReadingText((previous) => ({ ...previous, [work.id]: false }));
    }
  }

  async function analyze() {
    if (!model) return;
    setAnalyzing(true);
    setEvidenceOpen(null);
    try {
      const { provider, revision } = model;
      const request: AnalysisRequest = { source: query.source, target: { provider, revision }, works: works.map(({ id, title, publishedAt, likes, comments, text }) => ({
        id, title: title.slice(0, 1000), publishedAt, likes, comments, text: text?.slice(0, 10_000) ?? null,
      })) };
      const result = await api<AnalysisResult>('/api/topics/analyze', request);
      setAnalysis(result);
      setDraft((previous) => previous ?? result.draft);
      notify({ tone: 'success', message: '选题建议已生成。' });
    } catch (error) {
      notify({ tone: 'error', message: errorText(error) });
    } finally {
      setAnalyzing(false);
    }
  }

  async function save() {
    if (!draft) return;
    setSaving(true);
    setSaved(false);
    try {
      await api<TopicCard>(`/api/topics/cards/${draftId}`, { draft, references }, 'PUT');
      setSaved(true);
      notify({ tone: 'success', message: '已保存到选题库。' });
    } catch (error) {
      notify({ tone: 'error', message: errorText(error) });
    } finally {
      setSaving(false);
    }
  }

  function changeDraft(next: TopicDraft) {
    setDraft(next);
    setSaved(false);
  }

  function evidenceItem(item: AnalysisEvidence) {
    const work = works.find((candidate) => candidate.id === item.workId);
    if (!work) return null;
    return <li key={item.workId}>
      <button className="evidence-button" type="button" aria-expanded={evidenceOpen === item.workId} onClick={() => setEvidenceOpen((previous) => previous === item.workId ? null : item.workId)}>{item.observation}<Icon name="arrow" size={15} /></button>
      {evidenceOpen === item.workId && <div className="evidence-source"><strong>{work.title}</strong><blockquote>{item.excerpt}</blockquote>{work.sourceUrl && <a href={work.sourceUrl} target="_blank" rel="noreferrer">打开原作品</a>}</div>}
    </li>;
  }

  return <>
    <PageHeading title="作品对比" actions={<button className="button secondary" type="button" onClick={onSearch}><Icon name="chevron-left" size={15} /> 返回搜索</button>} />
    <section className="compare-grid" style={{ '--columns': works.length } as React.CSSProperties} aria-label="并排比较作品">
      {works.map((work) => <article className="compare-card" key={work.id}>
        <div className="compare-title"><WorkThumbnail source={work.coverUrl} large /><SourceBadge source={query.source} /><h2>{work.title}</h2><p className="subtle">{work.author ?? '作者未获取'}</p></div>
        <dl className="compare-metrics">
          <div><dt>发布时间</dt><dd>{work.publishedAt ? dates.format(new Date(work.publishedAt)) : <span className="missing">未获取</span>}</dd></div>
          <div><dt>点赞</dt><dd>{countLabel(work.likes)}</dd></div>
          <div><dt>评论</dt><dd>{countLabel(work.comments)}</dd></div>
        </dl>
        <section className="compare-text">
          <h3>作品文本</h3>
          {work.text ? <p className="detail-text">{work.text}</p> : <p className="subtle">这条结果暂未提供作品文本。</p>}
          {!work.text && !isSample && /^[1-9]\d{0,18}$/.test(work.id) && <button className="button secondary" type="button" disabled={readingText[work.id]} onClick={() => void readText(work)}>{readingText[work.id] ? '正在读取…' : '读取作品文本'}</button>}
        </section>
        {work.sourceUrl && <a className="reference-link" href={work.sourceUrl} target="_blank" rel="noreferrer">在抖音查看 <Icon name="external" size={14} /></a>}
      </article>)}
    </section>

    <section className="analysis-panel" aria-labelledby="analysis-title">
      <div className="section-heading"><div><h2 id="analysis-title">生成选题</h2><p className="subtle">结合这 {works.length} 条作品的内容结构，整理一个值得尝试的拍摄方向。</p></div></div>
      {model ? <>
        <p className="model-disclosure">目标服务 <strong>{modelProviders[model.provider]}</strong>{model.baseUrl && ` · ${new URL(model.baseUrl).host}`} · {model.model || '默认模型'}。生成时发送本页所选作品的标题、可用文本、发布时间和互动指标。</p>
        <div className="editor-actions"><button className="button primary" type="button" disabled={analyzing} onClick={() => void analyze()}>{analyzing ? '正在分析…' : '发送所选作品并生成'}</button><button className="button secondary" type="button" onClick={onSettings}>模型设置</button></div>
      </> : <button className="button secondary" type="button" onClick={onSettings}><Icon name="settings" size={16} /> 设置模型</button>}
      {!draft && <button className="text-button" type="button" onClick={() => changeDraft(blankDraft(query.keyword))}>手动填写选题卡</button>}
      {analysis && <div className="analysis-result">
        <section className="analysis-card"><h3>选题建议</h3><strong className="analysis-topic">{analysis.draft.title}</strong><p className="subtle">{analysis.draft.opening}</p>
          {draft && draft !== analysis.draft && <button className="text-button" type="button" disabled={saving} onClick={() => changeDraft(analysis.draft)}>用这份建议填入选题卡</button>}
        </section>
        <section className="analysis-card"><h3>原文证据</h3>
          {analysis.evidence.length ? <ul className="evidence-list">{analysis.evidence.map(evidenceItem)}</ul> : <p className="subtle">这次没有可以核对的原文引用。</p>}
        </section>
      </div>}
    </section>

    {draft && <section className="editor-panel" aria-label="选题卡"><div className="section-heading"><h2>选题卡</h2>{saved && <button className="button secondary" type="button" onClick={onLibrary}>查看选题库</button>}</div><TopicEditor draft={draft} references={references} onChange={changeDraft} onSave={() => void save()} saving={saving} /></section>}
  </>;
}
