import Fastify from 'fastify';
import { createDouyinCli } from './adapters/douyin.ts';
import { AppError } from './lib/errors.ts';
import { registerDouyinRoutes } from './routes/douyin-routes.ts';
import { registerModelRoutes } from './routes/model-routes.ts';
import { registerTopicRoutes, type TopicRouteOptions } from './routes/topic-routes.ts';
import { createModelSession } from './services/model-session.ts';

interface AppOptions extends TopicRouteOptions {
  modelFetch?: typeof fetch;
}

export function createApp(cli = createDouyinCli(), options: AppOptions = {}) {
  const app = Fastify({ bodyLimit: 8192 });
  const demoEnabled = options.demoEnabled === true;

  app.addHook('onRequest', async (request, reply) => {
    if (!request.url.startsWith('/api/')) return;
    const host = request.headers.host ?? '';
    const origin = request.headers.origin;
    if (!/^(127\.0\.0\.1|localhost)(?::\d{1,5})?$/.test(host) || (origin && origin !== `http://${host}`)) {
      return reply.code(403).send({ code: 'LOCAL_ONLY', message: '请从本机工作台页面访问。' });
    }
    reply.header('Cache-Control', 'no-store');
  });

  app.setErrorHandler((error, _request, reply) => {
    if (error instanceof AppError) return reply.code(error.statusCode).send({ code: error.code, message: error.message });
    const statusCode = error instanceof Error && 'statusCode' in error ? error.statusCode : undefined;
    if (typeof statusCode === 'number' && statusCode >= 400 && statusCode < 500) {
      return reply.code(statusCode).send({ code: 'INVALID_REQUEST', message: '提交的数据格式不正确，请检查后重试。' });
    }
    return reply.code(500).send({ code: 'INTERNAL_ERROR', message: '本地服务暂时无法完成这次操作。' });
  });

  app.get('/api/runtime', () => ({ demoEnabled }));
  registerDouyinRoutes(app, cli, demoEnabled);
  const models = createModelSession(options.modelFetch);
  registerModelRoutes(app, models);
  registerTopicRoutes(app, options, models);

  return app;
}
