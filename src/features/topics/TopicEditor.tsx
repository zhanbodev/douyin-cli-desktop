import { topicFields, topicMarkdown, type TopicDraft, type TopicReference } from '../../../shared/topics';
import { InputField, TextAreaField } from '../../components/ui/FormFields';

function downloadMarkdown(draft: TopicDraft, references: TopicReference[]) {
  const name = draft.title.trim().replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-').slice(0, 70) || '选题卡';
  const url = URL.createObjectURL(new Blob([topicMarkdown(draft, references)], { type: 'text/markdown;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `${name}.md`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

interface Props {
  draft: TopicDraft;
  references: TopicReference[];
  onChange: (next: TopicDraft) => void;
  onSave: () => void;
  saving: boolean;
  saved: boolean;
  saveError: string;
}

export function TopicEditor({ draft, references, onChange, onSave, saving, saved, saveError }: Props) {
  return <form className="topic-editor" onSubmit={(event) => { event.preventDefault(); onSave(); }}>
    <InputField label={topicFields.title.label} value={draft.title} onChange={(event) => onChange({ ...draft, title: event.target.value })} required disabled={saving} maxLength={topicFields.title.limit} />
    <div className="editor-fields">
      {(Object.keys(topicFields) as Array<keyof TopicDraft>).filter((key) => key !== 'title').map((key) => <TextAreaField label={topicFields[key].label} className={key === 'outline' ? 'outline-field' : undefined} key={key}
        rows={key === 'outline' ? 4 : 2} maxLength={topicFields[key].limit} disabled={saving} value={draft[key]} onChange={(event) => onChange({ ...draft, [key]: event.target.value })} />)}
    </div>
    {references.length > 0 && <section className="card-references"><h3>参考作品</h3><ul>{references.map((reference) => <li key={`${reference.source}-${reference.id}`}>{reference.url ? <a href={reference.url} target="_blank" rel="noreferrer">{reference.title}</a> : reference.title}{reference.source === 'sample' && <span className="muted">（示例）</span>}</li>)}</ul></section>}
    <div className="editor-actions">
      <button className="button primary" type="submit" disabled={saving || !draft.title.trim()}>{saving ? '正在保存…' : '保存选题卡'}</button>
      <button className="button secondary" type="button" disabled={!draft.title.trim()} onClick={() => downloadMarkdown(draft, references)}>导出 Markdown</button>
      {saved && <span className="saved-message" role="status">已保存到选题库</span>}
    </div>
    {saveError && <p className="notice danger" role="alert">{saveError}</p>}
  </form>;
}
