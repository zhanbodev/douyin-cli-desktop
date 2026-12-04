import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type { PageQuery } from '../../shared/pagination.ts';
import type { LoginResult, SearchRequest, SearchResult } from '../../shared/search.ts';
import type { createDouyinCli } from '../adapters/douyin.ts';
import { requireDemo, searchSample } from '../fixtures/sample.ts';
import { AppError } from '../lib/errors.ts';
import { cursorSchema, offsetPage } from '../lib/pagination.ts';

export function registerDouyinRoutes(app: FastifyInstance, cli: ReturnType<typeof createDouyinCli>, demoEnabled: boolean) {
  let pendingQr: { id: string; image: Buffer; expiresAt: string | null } | undefined;
  let loginRunning = false;

  app.get('/api/connection', () => cli.connection());

  async function login(action: 'start' | 'complete'): Promise<LoginResult> {
    if (loginRunning) throw new AppError('LOGIN_BUSY', '正在检查抖音登录，请稍等。', 409);
    loginRunning = true;
    try {
      const result = await cli.login(action, pendingQr?.image);
      if (result.status === 'connected') {
        pendingQr = undefined;
        return result;
      }
      const id = pendingQr?.image === result.image ? pendingQr.id : randomUUID();
      const expiresAt = result.expiresAt ?? pendingQr?.expiresAt ?? null;
      pendingQr = { id, image: result.image, expiresAt };
      return { status: 'pending', expiresAt, retryAfterSeconds: result.retryAfterSeconds, qrUrl: `/api/auth/qr/${id}` };
    } catch (error) {
      if (error instanceof AppError && error.code === 'QR_EXPIRED') pendingQr = undefined;
      throw error;
    } finally {
      loginRunning = false;
    }
  }

  app.post('/api/auth/start', () => login('start'));
  app.post('/api/auth/complete', () => login('complete'));
  app.get<{ Params: { id: string } }>('/api/auth/qr/:id', (request, reply) => {
    if (!pendingQr || pendingQr.id !== request.params.id || (pendingQr.expiresAt && Date.parse(pendingQr.expiresAt) <= Date.now())) {
      return reply.code(404).send({ code: 'QR_EXPIRED', message: '二维码已失效。' });
    }
    return reply.type('image/png').header('X-Content-Type-Options', 'nosniff').send(pendingQr.image);
  });

  app.post<{ Body: SearchRequest & PageQuery }>('/api/search', {
    schema: {
      body: {
        type: 'object',
        required: ['source', 'keyword', 'sort', 'window'],
        additionalProperties: false,
        properties: {
          source: { enum: ['sample', 'official'] },
          keyword: { type: 'string', minLength: 1, maxLength: 80 },
          sort: { enum: ['relevance', 'likes', 'newest'] },
          window: { enum: ['day', 'week', 'half-year', 'all'] },
          cursor: cursorSchema,
        },
      },
    },
  }, async (request): Promise<SearchResult> => {
    const { cursor, ...input } = request.body;
    const query = { ...input, keyword: input.keyword.trim() };
    if (!query.keyword) throw new AppError('KEYWORD_REQUIRED', '请输入关键词。', 400);
    requireDemo(demoEnabled, query.source === 'sample');
    const page = query.source === 'sample' ? offsetPage(searchSample(query), cursor) : await cli.search(query, cursor);
    return { ...query, ...page };
  });

  app.post<{ Body: { id: string } }>('/api/works/text', {
    schema: { body: { type: 'object', required: ['id'], additionalProperties: false,
      properties: { id: { type: 'string', pattern: '^[1-9][0-9]{0,18}$' } } } },
    bodyLimit: 512,
  }, async (request) => ({ text: await cli.text(request.body.id) }));
}
