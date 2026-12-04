import type { FastifyInstance } from 'fastify';
import { modelProviders, type ModelInput, type ModelProviderId } from '../../shared/models.ts';
import type { createModelSession } from '../services/model-session.ts';

const provider = { enum: Object.keys(modelProviders) };
const model = { type: 'string', maxLength: 150 };
const baseUrl = { type: 'string', maxLength: 1000 };
const apiKey = { type: 'string', maxLength: 1024 };

const input = {
  type: 'object',
  additionalProperties: false,
  properties: { provider, model, baseUrl, apiKey },
  required: ['provider', 'model'],
};

export function registerModelRoutes(app: FastifyInstance, models: ReturnType<typeof createModelSession>) {
  app.get('/api/model/settings', () => models.settings());
  app.put<{ Body: ModelInput | Omit<ModelInput, 'provider'> }>('/api/model/settings', {
    schema: { body: { ...input, required: ['model'] } },
  }, (request) => {
    const body = request.body;
    if ('provider' in body) return models.configure(body);
    const { active } = models.configure({ ...body, provider: 'compatible' });
    return { configured: true, baseUrl: active?.baseUrl, model: active?.model };
  });
  app.delete('/api/model/settings', () => models.clear());
  app.delete<{ Params: { provider: ModelProviderId } }>('/api/model/settings/:provider', {
    schema: { params: { type: 'object', properties: { provider }, required: ['provider'] } },
  }, (request) => models.clear(request.params.provider));
  app.post<{ Body: ModelInput }>('/api/model/test', {
    schema: { body: input },
  }, (request) => models.test(request.body));
}
