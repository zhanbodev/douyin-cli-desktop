import { AppError } from '../../lib/errors.ts';

export function modelUrl(input: string, localOnly = false) {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    throw new AppError('MODEL_URL', '请输入有效的模型服务地址。', 400);
  }
  const loopback = ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname);
  if (localOnly && !loopback) throw new AppError('MODEL_URL', 'Ollama 请使用本机回环地址。', 400);
  if (url.username || url.password || url.search || url.hash || (url.protocol !== 'https:' && !(loopback && url.protocol === 'http:'))) {
    throw new AppError('MODEL_URL', '模型服务请使用 HTTPS 地址。本机模型允许使用 HTTP。', 400);
  }
  return { baseUrl: url.origin + url.pathname.replace(/\/+$/, ''), loopback };
}

export function invalidResponse() {
  return new AppError('MODEL_OUTPUT', '模型返回了无法读取的内容，请重试或更换模型。', 502);
}

async function readJson(response: Response): Promise<unknown> {
  if (!response.body) throw invalidResponse();
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (let part = await reader.read(); !part.done; part = await reader.read()) {
      size += part.value.byteLength;
      if (size > 2 * 1024 * 1024) throw invalidResponse();
      chunks.push(part.value);
    }
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } finally {
    await reader.cancel().catch(() => {});
  }
}

export async function modelPost(
  send: typeof fetch,
  endpoint: string,
  body: unknown,
  options: { signal: AbortSignal; apiKey?: string; missingModelMessage?: string },
) {
  const { signal, apiKey, missingModelMessage } = options;
  try {
    const response = await send(endpoint, {
      method: 'POST',
      redirect: 'error',
      signal,
      headers: { 'Content-Type': 'application/json', ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}) },
      body: JSON.stringify(body),
    });
    if (!response.ok) {
      await response.body?.cancel().catch(() => {});
      if (response.status === 401 || response.status === 403) throw new AppError('MODEL_AUTH', '模型服务拒绝了当前凭据，请检查 API Key 和权限。', 502);
      if (response.status === 429) throw new AppError('MODEL_RATE_LIMIT', '模型服务暂时限流或额度不足，请稍后再试。', 429);
      if (response.status === 404 && missingModelMessage) throw new AppError('MODEL_NOT_FOUND', missingModelMessage, 502);
      throw new AppError('MODEL_RESPONSE', '模型服务未能完成请求，请检查服务地址和模型名称。', 502);
    }
    return await readJson(response);
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (signal.aborted) throw new AppError('MODEL_TIMEOUT', '模型服务响应超时，请稍后重试。', 504);
    if (error instanceof SyntaxError) throw invalidResponse();
    throw new AppError('MODEL_NETWORK', '无法连接模型服务，请检查地址和运行状态。', 502);
  }
}
