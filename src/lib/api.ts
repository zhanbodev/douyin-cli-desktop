export class ApiError extends Error {
  constructor(public readonly code: string, message: string) { super(message); }
}

export async function api<T>(path: string, body?: unknown, method = body === undefined ? 'GET' : 'POST', signal?: AbortSignal): Promise<T> {
  const response = await fetch(path, {
    method,
    signal,
    ...(body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  });
  const data = await response.json();
  if (!response.ok) throw new ApiError(data.code ?? 'API_ERROR', data.message ?? '操作失败，请稍后重试。');
  return data as T;
}

export function errorText(error: unknown) {
  return error instanceof ApiError ? error.message : '本地服务未响应，请刷新页面后重试。';
}
