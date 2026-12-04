import { resolve } from 'node:path';
import serveStatic from '@fastify/static';
import { createApp } from './app.ts';

const demoEnabled = process.argv.includes('--demo');
const app = createApp(undefined, { demoEnabled });

try {
  if (process.argv.includes('--dev')) {
    const [{ default: middie }, { createServer }] = await Promise.all([import('@fastify/middie'), import('vite')]);
    const vite = await createServer({ server: { middlewareMode: true, hmr: { server: app.server } } });
    app.addHook('onClose', () => vite.close());
    await app.register(middie);
    app.use((request, response, next) => {
      if (request.url?.startsWith('/api/')) next();
      else vite.middlewares(request, response, next);
    });
  } else {
    await app.register(serveStatic, { root: resolve('dist') });
  }

  const address = await app.listen({ host: '127.0.0.1', port: Number(process.env.PORT ?? '4177') });
  console.log(`抖音创作者工作台已启动 ${address}${demoEnabled ? '（示例模式）' : ''}`);
} catch (error) {
  console.error(error);
  process.exitCode = 1;
  await app.close();
}
