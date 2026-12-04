import { useState, type FormEvent } from 'react';
import type { ModelSettings as Settings } from '../../../shared/topics';
import { api, errorText } from '../../lib/api';
import { InputField } from '../../components/ui/FormFields';
import { Modal } from '../../components/ui/ui';

export function ModelSettings({ settings, onChange, onClose }: { settings: Settings; onChange: (next: Settings) => void; onClose: () => void }) {
  const [baseUrl, setBaseUrl] = useState(settings.configured ? settings.baseUrl : '');
  const [model, setModel] = useState(settings.configured ? settings.model : '');
  const [apiKey, setApiKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      onChange(await api<Settings>('/api/model/settings', { baseUrl, model, apiKey }, 'PUT'));
      onClose();
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  }

  async function clear() {
    setBusy(true);
    setError('');
    try {
      onChange(await api<Settings>('/api/model/settings', undefined, 'DELETE'));
      onClose();
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  }

  return <Modal title="模型设置" onClose={() => { if (!busy) onClose(); }}>
    <p className="subtle">使用支持 Chat Completions 的模型服务。设置和 API Key 仅在当前本地服务运行期间有效。</p>
    <form className="settings-form" onSubmit={submit}>
      <InputField label="Base URL" type="url" value={baseUrl} onChange={(event) => setBaseUrl(event.target.value)} placeholder="https://api.example.com/v1" required maxLength={1000} />
      <InputField label="模型名称" value={model} onChange={(event) => setModel(event.target.value)} required maxLength={150} />
      <InputField label="API Key" type="password" autoComplete="off" value={apiKey} onChange={(event) => setApiKey(event.target.value)} maxLength={1024} />
      <p className="sample-note">本机模型允许留空。修改远程模型设置时，重新输入 Key。</p>
      {error && <p className="notice danger" role="alert">{error}</p>}
      <div className="modal-actions settings-actions">{settings.configured && <button type="button" className="text-button" onClick={() => void clear()} disabled={busy}>清除模型设置</button>}<button type="button" className="button secondary" onClick={onClose} disabled={busy}>取消</button><button type="submit" className="button primary" disabled={busy}>应用设置</button></div>
    </form>
  </Modal>;
}
