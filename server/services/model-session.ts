import { randomUUID } from 'node:crypto';
import type { ModelInput, ModelProfile, ModelProviderId, ModelSettings } from '../../shared/models.ts';
import type { AnalysisRequest, AnalysisResult } from '../../shared/topics.ts';
import { claudeAdapter } from '../adapters/models/claude.ts';
import { codexAdapter } from '../adapters/models/codex.ts';
import { compatibleAdapter } from '../adapters/models/compatible.ts';
import { deepseekAdapter } from '../adapters/models/deepseek.ts';
import { ollamaAdapter } from '../adapters/models/ollama.ts';
import { opencodeAdapter } from '../adapters/models/opencode.ts';
import { object, type ModelAdapter, type ModelConnection } from '../adapters/models/types.ts';
import { AppError } from '../lib/errors.ts';
import { instructions, parseAnalysis, parseModelJson } from './analysis.ts';

interface StoredModel {
  profile: ModelProfile;
  connection: ModelConnection;
}

export function createModelSession(send: typeof fetch = fetch) {
  const adapters: Record<ModelProviderId, ModelAdapter> = {
    compatible: compatibleAdapter(send),
    codex: codexAdapter,
    deepseek: deepseekAdapter,
    claude: claudeAdapter,
    opencode: opencodeAdapter,
    ollama: ollamaAdapter(send),
  };
  const saved = new Map<ModelProviderId, StoredModel>();
  let active: StoredModel | undefined;

  function settings(): ModelSettings {
    return { active: active?.profile ?? null, profiles: Array.from(saved.values(), ({ profile }) => profile) };
  }

  function prepare(input: ModelInput) {
    const model = input.model.trim();
    if (/[\u0000-\u001f\u007f]/.test(model)) throw new AppError('MODEL_NAME', '模型名称不能包含控制字符。', 400);
    const previous = saved.get(input.provider)?.connection;
    return adapters[input.provider]({ ...input, model }, previous);
  }

  return {
    settings,
    configure(input: ModelInput): ModelSettings {
      const connection = prepare(input);
      const { model, baseUrl, apiKey } = connection;
      const profile: ModelProfile = {
        provider: input.provider, model, baseUrl, hasApiKey: Boolean(apiKey), revision: randomUUID(),
      };
      active = { profile, connection };
      saved.set(input.provider, active);
      return settings();
    },
    clear(provider = active?.profile.provider): ModelSettings {
      if (provider) saved.delete(provider);
      if (active?.profile.provider === provider) active = undefined;
      return settings();
    },
    async test(input: ModelInput) {
      const connection = prepare(input);
      const content = await connection.generate({
        instructions: 'This is a model connectivity check. Reply only with the JSON object {"ready":true}. Do not use any tools.',
        input: 'Run the connectivity check.',
      });
      try {
        if (object(parseModelJson(content))?.ready === true) return { ok: true };
      } catch (error) {
        if (!(error instanceof AppError) || error.code !== 'MODEL_OUTPUT') throw error;
      }
      throw new AppError('MODEL_TEST_OUTPUT', '模型已响应，但没有返回所需的 JSON 格式。请检查模型是否支持结构化文本。', 502);
    },
    async analyze(request: AnalysisRequest): Promise<AnalysisResult> {
      const current = active;
      if (!current) throw new AppError('MODEL_UNCONFIGURED', '请先在设置页启用一个模型。', 409);
      const { profile } = current;
      const { target } = request;
      const matches = 'revision' in target
        ? profile.provider === target.provider && profile.revision === target.revision
        : profile.provider === 'compatible' && profile.baseUrl === target.baseUrl && profile.model === target.model;
      if (!matches) throw new AppError('MODEL_CHANGED', '模型设置已更改。打开设置确认当前模型，再重新生成。', 409);
      const works = request.works.map(({ id, title, text, publishedAt, likes, comments }) => ({ id, title, text, publishedAt, likes, comments }));
      if (new Set(works.map((work) => work.id)).size !== works.length) {
        throw new AppError('DUPLICATE_WORK', '请选择两到三条不同的参考作品。', 400);
      }
      const content = await current.connection.generate({ instructions, input: JSON.stringify({ source: request.source, works }) });
      return parseAnalysis(content, works);
    },
  };
}
