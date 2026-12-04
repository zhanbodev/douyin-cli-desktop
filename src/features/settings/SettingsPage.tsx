import { useState, type FormEvent } from 'react';
import { modelProviders, type ModelInput, type ModelProfile, type ModelProviderId, type ModelSettings } from '../../../shared/models';
import { InputField, SelectField } from '../../components/ui/FormFields';
import { useToast } from '../../components/ui/Toast';
import { PageHeading } from '../../components/ui/ui';
import { api, errorText } from '../../lib/api';

const help: Record<ModelProviderId, string> = {
  compatible: '填写支持 Chat Completions 的服务地址、模型名称和 API Key。本机服务的 Key 可以留空。',
  codex: '使用本机 Codex CLI 的登录状态。请先在终端通过 codex login 完成登录。',
  deepseek: '通过本机 dsh 调用 DeepSeek。填写 API Key，或在启动工作台前设置 DEEPSEEK_API_KEY。',
  claude: '使用本机 Claude Code 的登录状态。请先在终端登录 claude。',
  opencode: '先在终端用 OpenCode 连接模型服务，再用 opencode models 查看 provider/model 标识。',
  ollama: '启动本机 Ollama，填写已下载的模型名称。可用 ollama list 查看。',
};

interface SettingsPageProps {
  settings: ModelSettings;
  onChange: (settings: ModelSettings) => void;
  onBack?: () => void;
}

export function SettingsPage({ settings, onChange, onBack }: SettingsPageProps) {
  const [provider, setProvider] = useState<ModelProviderId>(settings.active?.provider ?? 'compatible');
  const [busy, setBusy] = useState(false);
  const profile = settings.profiles.find((entry) => entry.provider === provider);
  const active = settings.active;

  return <>
    <PageHeading title="设置" actions={onBack && <button type="button" className="button secondary" onClick={onBack}>返回作品对比</button>} />
    <section className="editor-panel model-settings" aria-labelledby="models-heading">
      <div className="section-heading">
        <h2 id="models-heading">模型接入</h2>
        <p className="model-settings-current">{active ? <>当前启用 <strong>{modelProviders[active.provider]} · {active.model || '默认模型'}</strong></> : '尚未启用模型'}</p>
      </div>
      <SelectField label="接入方式" value={provider} options={modelProviders} onValueChange={setProvider} disabled={busy} />
      <ModelSettingsForm key={provider} provider={provider} profile={profile} busy={busy} onBusy={setBusy} onChange={onChange} />
      <p className="sample-note">工作台重启后需重新应用设置。已在终端完成的 CLI 登录仍可使用。</p>
    </section>
  </>;
}

function ModelSettingsForm({ provider, profile, busy, onBusy, onChange }: {
  provider: ModelProviderId;
  profile?: ModelProfile;
  busy: boolean;
  onBusy: (busy: boolean) => void;
  onChange: (settings: ModelSettings) => void;
}) {
  const defaultUrl = provider === 'ollama' ? 'http://127.0.0.1:11434' : '';
  const [baseUrl, setBaseUrl] = useState(profile?.baseUrl ?? defaultUrl);
  const [model, setModel] = useState(profile?.model ?? '');
  const [apiKey, setApiKey] = useState('');
  const [operation, setOperation] = useState<'test' | 'save' | 'clear' | null>(null);
  const { notify } = useToast();
  const showAddress = provider === 'compatible' || provider === 'ollama';
  const askForKey = provider === 'compatible' || provider === 'deepseek';
  const requireModel = showAddress || provider === 'opencode';

  async function run(action: NonNullable<typeof operation>) {
    onBusy(true);
    setOperation(action);
    const input: ModelInput = { provider, model, ...(showAddress ? { baseUrl } : {}), ...(askForKey ? { apiKey } : {}) };
    try {
      if (action === 'test') {
        await api<{ ok: true }>('/api/model/test', input);
        notify({ tone: 'success', message: '测试通过，模型返回了预期格式。' });
        return;
      }
      const next = action === 'save'
        ? await api<ModelSettings>('/api/model/settings', input, 'PUT')
        : await api<ModelSettings>(`/api/model/settings/${provider}`, undefined, 'DELETE');
      onChange(next);
      const saved = next.profiles.find((entry) => entry.provider === provider);
      setBaseUrl(saved?.baseUrl ?? defaultUrl);
      setModel(saved?.model ?? '');
      setApiKey('');
      notify({ tone: 'success', message: action === 'save' ? '设置已保存，并用于下一次选题分析。' : '已清除此接入的设置。' });
    } catch (cause) {
      notify({ tone: 'error', message: errorText(cause) });
    } finally {
      onBusy(false);
      setOperation(null);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (showAddress && !baseUrl.trim()) {
      notify({ tone: 'warning', message: '请填写模型服务地址。' });
      return;
    }
    if (requireModel && !model.trim()) {
      notify({ tone: 'warning', message: '请填写模型名称。' });
      return;
    }
    const button = (event.nativeEvent as SubmitEvent).submitter;
    void run(button?.getAttribute('value') === 'test' ? 'test' : 'save');
  }

  return <form className="settings-form" noValidate onSubmit={submit}>
    <p className="subtle">{help[provider]}</p>
    {showAddress && <InputField label="服务地址（Base URL）" type="url" value={baseUrl}
      onChange={(event) => setBaseUrl(event.target.value)}
      placeholder={provider === 'ollama' ? defaultUrl : 'https://api.example.com/v1'}
      required disabled={busy} maxLength={1000} />}
    <InputField label="模型名称" value={model} onChange={(event) => setModel(event.target.value)}
      placeholder={provider === 'opencode' ? 'provider/model' : provider === 'ollama' ? '例如 qwen3:8b' : requireModel ? undefined : '留空使用工具默认模型'}
      required={requireModel} disabled={busy} maxLength={150} />
    {askForKey && <InputField label="API Key" type="password" autoComplete="off" value={apiKey}
      onChange={(event) => setApiKey(event.target.value)}
      placeholder={profile?.hasApiKey ? '留空保留当前 Key' : undefined} disabled={busy} maxLength={1024} />}
    <div className="editor-actions">
      <button type="submit" value="save" className="button primary" disabled={busy}>{operation === 'save' ? '正在保存…' : '保存并启用'}</button>
      <button type="submit" value="test" className="button secondary" disabled={busy}>{operation === 'test' ? '正在测试…' : '测试连接'}</button>
      {profile && <button type="button" className="text-button" onClick={() => void run('clear')} disabled={busy}>清除此接入</button>}
    </div>
  </form>;
}
