import { execFile } from 'node:child_process';
import { constants } from 'node:fs';
import { access, open } from 'node:fs/promises';
import { homedir } from 'node:os';
import { delimiter, isAbsolute, join, resolve } from 'node:path';
import { pageSize, type PageResult } from '../../shared/pagination.ts';
import type { Connection, LoginResult, SearchRequest, Work } from '../../shared/search.ts';
import { AppError as CliError } from '../lib/errors.ts';

type JsonObject = Record<string, unknown>;
type CliLogin = Omit<Extract<LoginResult, { status: 'pending' }>, 'qrUrl'> & { image: Buffer };

function object(value: unknown): JsonObject | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? value as JsonObject : null;
}

function nonemptyString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function count(value: unknown): number | null {
  if (typeof value !== 'number' && !(typeof value === 'string' && /^\d+$/.test(value))) return null;
  const number = Number(value);
  return Number.isSafeInteger(number) && number >= 0 ? number : null;
}

function time(value: unknown): string | null {
  const numeric = count(value);
  if (numeric === 0) return null;
  const milliseconds = numeric === null
    ? (typeof value === 'string' ? Date.parse(value) : NaN)
    : (numeric < 1e12 ? numeric * 1000 : numeric);
  const date = new Date(milliseconds);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function httpsUrl(value: unknown): string | null {
  const input = nonemptyString(value);
  if (!input) return null;
  try {
    const url = new URL(input);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

export function parseCliJson(stdout: string): unknown {
  return JSON.parse(stdout, (_key: string, value: unknown, context?: { source?: string }) => {
    if (typeof value === 'number' && !Number.isSafeInteger(value) && /^-?\d+$/.test(context?.source ?? '')) {
      return context?.source;
    }
    return value;
  });
}

function toWork(value: unknown): Work | null {
  const entry = object(value);
  if (!entry) return null;
  const work = object(entry.aweme_info ?? entry.awemeInfo ?? entry.video_info ?? entry.videoInfo) ?? entry;
  const identifier = work.aweme_id ?? work.awemeId ?? work.video_id ?? work.videoId ?? work.item_id ?? work.id;
  const id = nonemptyString(identifier) ?? (count(identifier) !== null ? String(identifier) : null);
  if (!id) return null;

  const author = object(work.author ?? work.author_info ?? work.authorInfo);
  const statistics = object(work.statistics ?? work.stats) ?? {};
  const share = object(work.share_info ?? work.shareInfo);
  const video = object(work.video);
  const cover = object(video?.cover ?? work.cover);
  const coverUrls = cover?.url_list ?? cover?.urlList;
  const sharedUrl = httpsUrl(work.share_url ?? work.shareUrl ?? share?.share_url ?? share?.shareUrl);
  return {
    id,
    title: nonemptyString(work.title ?? work.desc ?? work.description ?? work.caption) ?? '未获取标题',
    author: nonemptyString(author?.nickname ?? author?.name ?? work.author_name ?? work.authorName ?? work.author),
    publishedAt: time(work.create_time ?? work.createTime ?? work.publish_time ?? work.publishTime),
    likes: count(statistics.digg_count ?? statistics.diggCount ?? statistics.like_count ?? statistics.likeCount ?? work.digg_count ?? work.like_count ?? work.likeCount),
    comments: count(statistics.comment_count ?? statistics.commentCount ?? work.comment_count ?? work.commentCount),
    coverUrl: httpsUrl(work.cover_url ?? work.coverUrl ?? (Array.isArray(coverUrls) ? coverUrls[0] : null)),
    sourceUrl: sharedUrl ?? (/^\d+$/.test(id) ? `https://www.douyin.com/video/${id}` : null),
    text: nonemptyString(entry.high_quality_text ?? entry.highQualityText ?? work.high_quality_text ?? work.highQualityText),
  };
}

function findVideoList(value: unknown, depth = 0): { entries: unknown[]; metadata: JsonObject[] } | null {
  if (depth > 3) return null;
  const body = object(value);
  if (!body) return null;
  for (const key of ['video_list', 'videoList', 'aweme_list', 'awemeList']) {
    if (Array.isArray(body[key])) return { entries: body[key], metadata: [body] };
  }
  for (const key of ['data', 'result', 'body', 'response']) {
    const nested = findVideoList(body[key], depth + 1);
    if (nested) return { entries: nested.entries, metadata: [...nested.metadata, body] };
  }
  return null;
}

interface SearchContinuation {
  cursor: string;
  searchId: string;
}

function integerCursor(value: unknown): string | null {
  const string = typeof value === 'number' && Number.isSafeInteger(value) ? String(value) : nonemptyString(value);
  if (!string || !/^\d{1,19}$/.test(string) || BigInt(string) > 9223372036854775807n) return null;
  return BigInt(string).toString();
}

export function decodeSearchCursor(token: string): SearchContinuation {
  try {
    const data = object(JSON.parse(Buffer.from(token, 'base64url').toString('utf8')));
    const cursor = integerCursor(data?.cursor);
    const searchId = nonemptyString(data?.searchId);
    if (cursor && searchId && /^[!-~]{1,256}$/.test(searchId)) return { cursor, searchId };
  } catch {
    // Invalid tokens are handled uniformly below.
  }
  throw new CliError('PAGE_CURSOR', '分页位置无效，请回到第一页重新查询。', 400);
}

export function normalizeSearch(data: unknown, previous?: SearchContinuation): PageResult<Work> {
  const result = findVideoList(data);
  const entries = result?.entries;
  const works = new Map<string, Work>();
  for (const entry of entries ?? []) {
    const work = toWork(entry);
    if (work && !works.has(work.id)) works.set(work.id, work);
  }
  if (!entries || (entries.length > 0 && works.size === 0)) {
    throw new CliError('RESPONSE_SHAPE', '抖音返回了暂时无法识别的搜索数据。', 502);
  }
  const metadata = result?.metadata.flatMap((body) => [body, object(body.page_info ?? body.pageInfo ?? body.pagination), object(body.extra)]) ?? [];
  const more = metadata.map((body) => body?.has_more ?? body?.hasMore).find((value) => value !== undefined && value !== null);
  const cursor = metadata.map((body) => integerCursor(body?.cursor ?? body?.next_cursor ?? body?.nextCursor)).find((value) => value !== null);
  const returnedId = metadata.map((body) => nonemptyString(body?.search_id ?? body?.searchId)).find((value) => value !== null);
  const searchId = previous?.searchId ?? returnedId;
  const hasMore = more === true || more === 1 || more === '1' || more === 'true';
  const next = hasMore && cursor && cursor !== (previous?.cursor ?? '0') && searchId && /^[!-~]{1,256}$/.test(searchId)
    ? Buffer.from(JSON.stringify({ cursor, searchId } satisfies SearchContinuation)).toString('base64url')
    : null;
  return { items: [...works.values()], pageSize, nextCursor: next, total: null,
    ...(hasMore && !next ? { paginationWarning: '抖音没有返回可继续查询的分页信息。' } : {}) };
}

export function normalizeVideoText(value: unknown, depth = 0): string | null {
  const body = object(value);
  if (!body || depth > 3) return null;
  const text = nonemptyString(body.high_quality_text ?? body.highQualityText);
  if (text) return text;
  for (const key of ['data', 'result', 'body', 'response']) {
    const nested = normalizeVideoText(body[key], depth + 1);
    if (nested) return nested;
  }
  return null;
}

function cliFailure(reply: JsonObject): CliError {
  const error = object(reply.error);
  const code = nonemptyString(error?.code) ?? nonemptyString(reply.code) ?? 'CLI_FAILED';
  if (code === 'AUTH_EXPIRED') {
    return new CliError('LOGIN_EXPIRED', '抖音登录已过期，请重新扫码登录。', 401);
  }
  if (/^(AUTH_REQUIRED|AUTH_CREDENTIALS_MISSING|AUTH_DEVICE_CHANGED)$/.test(code)) {
    return new CliError('LOGIN_REQUIRED', '请扫码连接抖音后继续。', 401);
  }
  if (/SCOPE|PERMISSION|FORBIDDEN/.test(code)) {
    return new CliError('PERMISSION_REQUIRED', '当前抖音账号缺少执行这项操作所需的权限。', 403);
  }
  if (/TIMEOUT|CANCELED|NETWORK/.test(code)) {
    return new CliError('CLI_NETWORK', '无法及时连接抖音，请稍后重试。', 502);
  }
  if (/RATE_LIMIT|TOO_MANY/.test(code)) {
    return new CliError('CLI_RATE_LIMITED', '抖音暂时限制了查询频率，请稍后重试。', 429);
  }
  if (/QR.*EXPIRED|PENDING.*(EXPIRED|MISSING)/.test(code)) {
    return new CliError('QR_EXPIRED', '登录二维码已失效，请重新扫码。', 409);
  }
  if (code === 'AUTH_DEVICE_UNAVAILABLE') {
    return new CliError('CLI_DEVICE', '官方 CLI 暂时无法完成设备校验，请检查网络后重试。', 502);
  }
  return new CliError('CLI_FAILED', '官方 CLI 未能完成这次操作，请稍后重试。', 502);
}

function run(binary: string, args: string[]): Promise<{ stdout: string; failed: boolean }> {
  return new Promise((resolveRun, rejectRun) => {
    execFile(binary, args, { encoding: 'utf8', timeout: 25_000, maxBuffer: 8 * 1024 * 1024 }, (error, stdout) => {
      if (error?.killed) {
        rejectRun(new CliError('CLI_TIMEOUT', '官方 CLI 没有及时响应，请稍后重试。', 504));
      } else {
        resolveRun({ stdout: stdout.trim(), failed: Boolean(error) });
      }
    });
  });
}

async function command(binary: string, args: string[]): Promise<unknown> {
  const { stdout, failed } = await run(binary, args);
  let reply: JsonObject | null;
  try {
    reply = object(parseCliJson(stdout));
  } catch {
    throw new CliError('CLI_OUTPUT', '无法读取官方 CLI 的返回结果，请检查安装或稍后重试。', 502);
  }
  if (!reply) throw new CliError('CLI_OUTPUT', '官方 CLI 返回了无法识别的数据。', 502);
  if (failed || reply.ok === false) throw cliFailure(reply);
  return reply.data ?? reply;
}

async function pngAt(path: string): Promise<Buffer> {
  if (!isAbsolute(path)) throw new CliError('QR_UNAVAILABLE', '官方 CLI 没有返回有效的二维码。', 502);
  try {
    const file = await open(path, constants.O_RDONLY | constants.O_NONBLOCK);
    try {
      const stats = await file.stat();
      if (stats.isFile() && stats.size >= 8 && stats.size <= 2 * 1024 * 1024) {
        const image = Buffer.alloc(stats.size);
        const { bytesRead } = await file.read(image);
        if (bytesRead === image.length && image.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) return image;
      }
    } finally {
      await file.close();
    }
  } catch {
    // Keep local paths and filesystem errors on the server.
  }
  throw new CliError('QR_UNAVAILABLE', '无法显示登录二维码，请重新发起扫码。', 502);
}

export function normalizeConnectionStatus(value: unknown, now = Date.now()): Pick<Connection, 'state' | 'expiresAt'> {
  const status = object(value);
  const expiresAt = time(status?.token_expires_at);
  const reason = nonemptyString(status?.reauthorization_reason);
  if (status?.token_expired === true || status?.credential_status === 'expired'
      || (reason && /^(?:(?:token|credentials?)_)?expired$/i.test(reason))
      || (expiresAt && Date.parse(expiresAt) <= now)) {
    return { state: 'expired' };
  }
  if (status?.logged_in === true && status.reauthorization_required !== true) {
    return { state: 'connected', ...(expiresAt ? { expiresAt } : {}) };
  }
  return { state: 'login-required' };
}

export function createDouyinCli() {
  let binary: string | undefined;

  async function installedBinary(): Promise<string | undefined> {
    if (binary) return binary;
    const isWindows = process.platform === 'win32';
    const filename = `douyin-open-cli${isWindows ? '.exe' : ''}`;
    const normalInstall = isWindows && process.env.LOCALAPPDATA
      ? join(process.env.LOCALAPPDATA, 'douyin-open-cli', 'bin', filename)
      : join(homedir(), '.local', 'bin', filename);
    const pathInstalls = (process.env.PATH ?? '').split(delimiter).filter(isAbsolute).map((directory) => join(directory, filename));
    const candidates = process.env.DOUYIN_CLI_PATH
      ? [resolve(process.env.DOUYIN_CLI_PATH)]
      : [normalInstall, ...pathInstalls, resolve('.local-tools', 'bin', filename)];

    for (const candidate of new Set(candidates)) {
      try {
        await access(candidate, constants.X_OK);
        binary = candidate;
        return binary;
      } catch {
        // Try the next installation path.
      }
    }
  }

  async function requireBinary(): Promise<string> {
    const detected = await installedBinary();
    if (detected) return detected;
    throw new CliError('CLI_MISSING', '请先安装官方抖音 CLI，然后刷新连接状态。', 503);
  }

  return {
    async connection(): Promise<Connection> {
      const detected = await installedBinary();
      if (!detected) return { installed: false, version: null, state: 'unavailable' };
      const versionResult = await run(detected, ['--version']);
      const version = versionResult.stdout.match(/\bv?(\d+\.\d+\.\d+(?:-[\w.-]+)?)/)?.[1] ?? null;
      if (versionResult.failed) return { installed: true, version, state: 'unavailable' };
      try {
        const status = await command(detected, ['auth', 'status']);
        return { installed: true, version, ...normalizeConnectionStatus(status) };
      } catch (error) {
        if (error instanceof CliError && error.code === 'LOGIN_EXPIRED') return { installed: true, version, state: 'expired' };
        if (error instanceof CliError && error.code === 'LOGIN_REQUIRED') return { installed: true, version, state: 'login-required' };
        return { installed: true, version, state: 'unavailable' };
      }
    },

    async login(action: 'start' | 'complete', previousImage?: Buffer): Promise<CliLogin | { status: 'connected' }> {
      const detected = await requireBinary();
      const data = object(await command(detected, ['auth', 'login', action === 'start' ? '--begin' : '--complete']));
      if (data?.status === 'success') return { status: 'connected' };
      if (data?.status !== 'pending') throw new CliError('LOGIN_STATE', '暂时无法确认扫码结果，请刷新连接状态。', 502);
      const path = nonemptyString(data.qr_image_path);
      const image = path ? await pngAt(path) : previousImage;
      if (!image) throw new CliError('QR_UNAVAILABLE', '无法显示登录二维码，请重新发起扫码。', 502);
      return { status: 'pending', image, expiresAt: time(data.expires_at), retryAfterSeconds: Math.max(1, count(data.retry_after_seconds) ?? 3) };
    },

    async search(request: SearchRequest, token?: string): Promise<PageResult<Work>> {
      const previous = token ? decodeSearchCursor(token) : undefined;
      const detected = await requireBinary();
      const window = { day: '1', week: '7', 'half-year': '180', all: '0' }[request.window];
      const sort = { relevance: '0', likes: '1', newest: '2' }[request.sort];
      const data = await command(detected, [
        'search', 'video', `--keyword=${request.keyword}`, '--count', String(pageSize), '--publish-time', window, '--sort-type', sort,
        ...(previous ? [`--cursor=${previous.cursor}`, `--search-id=${previous.searchId}`] : []),
      ]);
      return normalizeSearch(data, previous);
    },

    async text(id: string): Promise<string | null> {
      if (!/^[1-9]\d{0,18}$/.test(id) || BigInt(id) > 9223372036854775807n) {
        throw new CliError('INVALID_VIDEO_ID', '这条作品缺少有效的抖音作品 ID。', 400);
      }
      const detected = await requireBinary();
      const data = await command(detected, ['video', 'text', '--video-id', id]);
      return normalizeVideoText(data);
    },
  };
}
