export const modelProviders = {
  compatible: 'Chat Completions 兼容 API',
  codex: 'Codex CLI',
  deepseek: 'DeepSeek Harness',
  claude: 'Claude Code',
  opencode: 'OpenCode',
  ollama: 'Ollama 本地模型',
} as const;

export type ModelProviderId = keyof typeof modelProviders;

export interface ModelInput {
  provider: ModelProviderId;
  model: string;
  baseUrl?: string;
  apiKey?: string;
}

export interface ModelProfile {
  provider: ModelProviderId;
  model: string;
  baseUrl?: string;
  hasApiKey: boolean;
  revision: string;
}

export interface ModelSettings {
  active: ModelProfile | null;
  profiles: ModelProfile[];
}
