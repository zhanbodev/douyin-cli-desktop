import { AppError } from '../../lib/errors.ts';
import { invalidResponse, modelPost, modelUrl } from './http.ts';
import { object, type ModelAdapter } from './types.ts';

export function ollamaAdapter(send: typeof fetch): ModelAdapter {
  return (input) => {
    const { baseUrl } = modelUrl(input.baseUrl || 'http://127.0.0.1:11434', true);
    if (!input.model) throw new AppError('MODEL_NAME', '请输入已下载的 Ollama 模型名称。', 400);
    const localModelError = () => new AppError('MODEL_LOCAL_REQUIRED', '此接入仅支持已下载的 Ollama 本地模型。', 400);
    if (/(?:[:\/-])cloud$/i.test(input.model)) throw localModelError();

    return {
      baseUrl, model: input.model,
      async generate(prompt) {
        const options = {
          signal: AbortSignal.timeout(180_000),
          missingModelMessage: 'Ollama 找不到这个模型。请先下载，再填写完整的模型名称。',
        };
        const model = object(await modelPost(send, `${baseUrl}/api/show`, { model: input.model }, options));
        if (!model) throw invalidResponse();
        if (model.remote_host || model.remote_model) throw localModelError();
        const result = object(await modelPost(send, `${baseUrl}/api/chat`, {
          model: input.model,
          format: 'json',
          stream: false,
          messages: [
            { role: 'system', content: prompt.instructions },
            { role: 'user', content: prompt.input },
          ],
        }, options));
        return object(result?.message)?.content;
      },
    };
  };
}
