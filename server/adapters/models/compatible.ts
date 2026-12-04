import { AppError } from '../../lib/errors.ts';
import { modelPost, modelUrl } from './http.ts';
import { object, type ModelAdapter } from './types.ts';

export function compatibleAdapter(send: typeof fetch): ModelAdapter {
  return (input, previous) => {
    const { baseUrl: url, loopback } = modelUrl(input.baseUrl ?? '');
    const baseUrl = url.replace(/\/chat\/completions$/, '');
    const apiKey = input.apiKey?.trim() || (previous?.baseUrl === baseUrl ? previous.apiKey : undefined);
    if (!input.model) throw new AppError('MODEL_NAME', '请输入模型名称。', 400);
    if ((!loopback && !apiKey) || !/^[\x21-\x7e]*$/.test(apiKey ?? '')) {
      throw new AppError('MODEL_KEY', '请输入该模型服务的有效 API Key。', 400);
    }
    return {
      baseUrl, model: input.model, apiKey,
      async generate(prompt) {
        const result = object(await modelPost(send, `${baseUrl}/chat/completions`, {
          model: input.model,
          stream: false,
          messages: [
            { role: 'system', content: prompt.instructions },
            { role: 'user', content: prompt.input },
          ],
        }, { signal: AbortSignal.timeout(50_000), apiKey }));
        const choice = Array.isArray(result?.choices) ? object(result.choices[0]) : undefined;
        return object(choice?.message)?.content;
      },
    };
  };
}
