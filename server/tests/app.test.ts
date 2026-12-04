import assert from 'node:assert/strict';
import test from 'node:test';
import type { SearchRequest } from '../../shared/search.ts';
import { createApp } from '../app.ts';
import { decodeSearchCursor, normalizeConnectionStatus, normalizeSearch, normalizeVideoText, parseCliJson } from '../adapters/douyin.ts';
import { AppError } from '../lib/errors.ts';

const sampleQuery: SearchRequest = { source: 'sample', keyword: '本地 AI 工具', sort: 'likes', window: 'week' };

test('已过期的抖音凭证不会显示成已连接', () => {
  const expiresAt = '2026-12-04T12:00:00.000Z';
  const login = { logged_in: true, token_expires_at: expiresAt };
  assert.deepEqual(normalizeConnectionStatus(login, Date.parse(expiresAt) - 1), { state: 'connected', expiresAt });
  assert.deepEqual(normalizeConnectionStatus(login, Date.parse(expiresAt)), { state: 'expired' });
  assert.deepEqual(normalizeConnectionStatus({ logged_in: true, token_expired: true }), { state: 'expired' });
  assert.deepEqual(normalizeConnectionStatus({ logged_in: false, credential_status: 'expired' }), { state: 'expired' });
  assert.deepEqual(normalizeConnectionStatus({ logged_in: false, reauthorization_reason: 'token_expired' }), { state: 'expired' });
  assert.deepEqual(normalizeConnectionStatus({ logged_in: false, credential_status: 'missing' }), { state: 'login-required' });
  assert.deepEqual(normalizeConnectionStatus({ logged_in: true, reauthorization_required: true }), { state: 'login-required' });
});

test('搜索会保留长作品 ID、零互动数和缺失字段', () => {
  const payload = parseCliJson('{"data":{"video_list":[{"aweme_info":{"aweme_id":7491116687000000123,"desc":"参考视频","statistics":{"digg_count":0}},"high_quality_text":"作品文本"}]}}');
  const [work] = normalizeSearch(payload).items;
  assert.equal(work.id, '7491116687000000123');
  assert.equal(work.likes, 0);
  assert.equal(work.comments, null);
  assert.equal(work.text, '作品文本');
  assert.equal(work.sourceUrl, 'https://www.douyin.com/video/7491116687000000123');
  assert.deepEqual(normalizeSearch({ video_list: [] }).items, []);
  assert.throws(() => normalizeSearch({ unexpected: [] }), { code: 'RESPONSE_SHAPE' });
  assert.equal(normalizeVideoText({ data: { high_quality_text: '官方文本' } }), '官方文本');
});

test('示例模式支持服务端分页、时间过滤和点赞排序，跨站请求会被拦截', async (context) => {
  const app = createApp(undefined, { demoEnabled: true });
  context.after(() => app.close());
  assert.deepEqual((await app.inject('/api/runtime')).json(), { demoEnabled: true });
  const response = await app.inject({ method: 'POST', url: '/api/search', payload: sampleQuery });
  assert.equal(response.statusCode, 200);
  const first = response.json();
  assert.equal(first.source, 'sample');
  assert.equal(first.items.length, 5);
  assert.equal(first.total, 8);
  assert.equal(first.items[0].likes, 12846);
  const second = (await app.inject({ method: 'POST', url: '/api/search', payload: { ...sampleQuery, cursor: first.nextCursor } })).json();
  assert.equal(second.items.length, 3);
  assert.equal(second.nextCursor, null);
  assert.equal(new Set([...first.items, ...second.items].map(({ id }) => id)).size, 8);

  const day = await app.inject({ method: 'POST', url: '/api/search', payload: { ...sampleQuery, window: 'day' } });
  assert.equal(day.statusCode, 200);
  assert.equal(day.json().items.length, 2);

  const foreign = await app.inject({ method: 'POST', url: '/api/search', headers: { origin: 'https://example.com' }, payload: sampleQuery });
  assert.equal(foreign.statusCode, 403);
});

test('普通模式不返回示例数据', async (context) => {
  const app = createApp();
  context.after(() => app.close());
  assert.deepEqual((await app.inject('/api/runtime')).json(), { demoEnabled: false });
  const sample = await app.inject({ method: 'POST', url: '/api/search', payload: sampleQuery });
  assert.equal(sample.statusCode, 403);
  assert.equal(sample.json().code, 'DEMO_DISABLED');
});

test('官方分页保留首刷的 search_id 和无损游标', () => {
  const first = normalizeSearch(parseCliJson('{"data":{"video_list":[],"has_more":1,"cursor":9223372036854775000},"extra":{"search_id":"search-first"}}'));
  assert.equal(first.total, null);
  assert.ok(first.nextCursor);
  const previous = decodeSearchCursor(first.nextCursor);
  assert.deepEqual(previous, { cursor: '9223372036854775000', searchId: 'search-first' });
  const second = normalizeSearch({ video_list: [], cursor: '9223372036854775010', has_more: true, search_id: 'search-next' }, previous);
  assert.ok(second.nextCursor);
  assert.deepEqual(decodeSearchCursor(second.nextCursor), { cursor: '9223372036854775010', searchId: 'search-first' });
  const missing = normalizeSearch({ video_list: [], cursor: '6', has_more: true });
  assert.equal(missing.nextCursor, null);
  assert.ok(missing.paginationWarning);
});

test('授权错误和权限错误不会被显示成空结果', async (context) => {
  const app = createApp({
    async connection() { return { installed: true, version: '1.0.6', state: 'login-required' }; },
    async login() { return { status: 'connected' }; },
    async search(request) {
      if (request.sort === 'newest') throw new AppError('PERMISSION_REQUIRED', '权限不足', 403);
      throw new AppError('LOGIN_REQUIRED', '扫码后继续搜索', 401);
    },
    async text(id) { return id === '7491116687000000123' ? '作品原文' : null; },
  });
  context.after(() => app.close());
  const request = { ...sampleQuery, source: 'official' };
  const login = await app.inject({ method: 'POST', url: '/api/search', payload: request });
  assert.equal(login.statusCode, 401);
  assert.equal(login.json().code, 'LOGIN_REQUIRED');
  const permission = await app.inject({ method: 'POST', url: '/api/search', payload: { ...request, sort: 'newest' } });
  assert.equal(permission.statusCode, 403);
  assert.equal(permission.json().code, 'PERMISSION_REQUIRED');
  const text = await app.inject({ method: 'POST', url: '/api/works/text', payload: { id: '7491116687000000123' } });
  assert.deepEqual(text.json(), { text: '作品原文' });
});

test('扫码确认后，二维码地址失效', async (context) => {
  const image = Buffer.from('89504e470d0a1a0a', 'hex');
  const app = createApp({
    async connection() { return { installed: true, version: '1.0.6', state: 'login-required' }; },
    async login(action, previousImage) {
      if (action === 'start') return { status: 'pending', expiresAt: null, retryAfterSeconds: 3, image };
      assert.equal(previousImage, image);
      return { status: 'connected' };
    },
    async search() { return { items: [], total: null, pageSize: 5, nextCursor: null }; },
    async text() { return null; },
  });
  context.after(() => app.close());
  const start = await app.inject({ method: 'POST', url: '/api/auth/start', payload: {} });
  assert.equal(start.json().status, 'pending');
  const qr = await app.inject(start.json().qrUrl);
  assert.equal(qr.headers['content-type'], 'image/png');
  assert.deepEqual(qr.rawPayload, image);
  const complete = await app.inject({ method: 'POST', url: '/api/auth/complete', payload: {} });
  assert.equal(complete.json().status, 'connected');
  assert.equal((await app.inject(start.json().qrUrl)).statusCode, 404);
});
