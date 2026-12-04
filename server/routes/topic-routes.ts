import { resolve } from 'node:path';
import type { FastifyInstance } from 'fastify';
import type { PageQuery } from '../../shared/pagination.ts';
import { topicFields, type AnalysisRequest, type TopicDraft, type TopicReference } from '../../shared/topics.ts';
import { createModelSession, type ModelInput } from '../adapters/model.ts';
import { requireDemo } from '../fixtures/sample.ts';
import { AppError } from '../lib/errors.ts';
import { cursorSchema, offsetPage } from '../lib/pagination.ts';
import { createCardStore } from '../storage/card-store.ts';

export interface TopicRouteOptions {
  dataDirectory?: string;
  modelFetch?: typeof fetch;
  demoEnabled?: boolean;
}

const source = { enum: ['sample', 'official'] };
const id = { type: 'string', minLength: 1, maxLength: 100 };
const title = { type: 'string', minLength: 1, maxLength: 1000 };
const nullableString = (maxLength: number) => ({ type: ['string', 'null'], maxLength });
const nullableCount = { type: ['integer', 'null'], minimum: 0, maximum: Number.MAX_SAFE_INTEGER };

function objectSchema(properties: Record<string, unknown>) {
  return { type: 'object', properties, required: Object.keys(properties), additionalProperties: false };
}

function referenceUrl(reference: TopicReference): TopicReference {
  if (!reference.url || reference.source === 'sample') return { ...reference, url: null };
  try {
    const url = new URL(reference.url);
    if (url.protocol === 'https:' && !url.username && !url.password) return { ...reference, url: url.href };
  } catch {
    // Keep the reference title when no valid link is available.
  }
  return { ...reference, url: null };
}

export function registerTopicRoutes(app: FastifyInstance, options: TopicRouteOptions) {
  const models = createModelSession(options.modelFetch);
  const demoEnabled = options.demoEnabled === true;
  const directory = resolve(options.dataDirectory ?? process.env.DOUYIN_DESK_DATA_DIR ?? '.local-data');
  const cards = createCardStore(demoEnabled ? resolve(directory, 'demo') : directory);

  app.get('/api/model/settings', () => models.settings());
  app.put<{ Body: ModelInput }>('/api/model/settings', {
    schema: { body: objectSchema({
      baseUrl: { type: 'string', minLength: 1, maxLength: 1000 },
      model: { type: 'string', minLength: 1, maxLength: 150 },
      apiKey: { type: 'string', maxLength: 1024 },
    }) },
  }, (request) => models.configure(request.body));
  app.delete('/api/model/settings', () => models.clear());

  app.post<{ Body: AnalysisRequest }>('/api/topics/analyze', {
    bodyLimit: 160 * 1024,
    schema: { body: objectSchema({
      source,
      target: objectSchema({ baseUrl: { type: 'string', minLength: 1, maxLength: 1000 }, model: { type: 'string', minLength: 1, maxLength: 150 } }),
      works: { type: 'array', minItems: 2, maxItems: 3, items: objectSchema({
        id, title, publishedAt: nullableString(40), likes: nullableCount, comments: nullableCount, text: nullableString(10_000),
      }) },
    }) },
  }, (request) => {
    requireDemo(demoEnabled, request.body.source === 'sample');
    return models.analyze(request.body);
  });

  app.get<{ Querystring: PageQuery }>('/api/topics/cards', {
    schema: { querystring: { type: 'object', additionalProperties: false, properties: { cursor: cursorSchema } } },
  }, async (request) => {
    const stored = await cards.list();
    const visible = demoEnabled ? stored : stored.filter((card) => card.references.every(({ source: referenceSource }) => referenceSource !== 'sample'));
    return offsetPage(visible, request.query.cursor);
  });
  app.put<{ Params: { id: string }; Body: { draft: TopicDraft; references: TopicReference[] } }>('/api/topics/cards/:id', {
    bodyLimit: 96 * 1024,
    schema: {
      params: objectSchema({ id: { type: 'string', pattern: '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$' } }),
      body: objectSchema({
        draft: objectSchema(Object.fromEntries(Object.entries(topicFields).map(([key, { limit }]) => [key, { type: 'string', maxLength: limit }]))),
        references: { type: 'array', maxItems: 3, items: objectSchema({ id, source, title, url: nullableString(2000) }) },
      }),
    },
  }, (request) => {
    const { draft, references } = request.body;
    requireDemo(demoEnabled, references.some(({ source: referenceSource }) => referenceSource === 'sample'));
    const name = draft.title.trim();
    if (!name) throw new AppError('CARD_TITLE', '请输入选题名称。', 400);
    return cards.save(request.params.id, { ...draft, title: name }, references.map(referenceUrl));
  });
}
