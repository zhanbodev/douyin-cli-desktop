import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { topicMarkdown, type AnalysisResult, type AnalysisWork, type TopicDraft, type TopicReference } from '../../shared/topics.ts';
import { createApp } from '../app.ts';

const draft: TopicDraft = {
  title: '从零装一套本地工具', audience: '第一次动手的创作者', problem: '不知道如何验证安装成功',
  opening: '先演示它跑起来的样子', outline: '展示效果\n提供验证步骤', observation: '观察评论是否仍在询问安装',
};
const works: AnalysisWork[] = [
  { id: '1', title: '先展示结果', text: '展示离线运行结果，再说明步骤。', publishedAt: null, likes: 123, comments: null },
  { id: '2', title: '安装演示', text: '从这里开始安装。', publishedAt: null, likes: 0, comments: 2 },
];

test('模型调用仅发送所选作品，返回证据须能在来源中找到', async (context) => {
  const fakeKey = 'local-fixture-key';
  let calls = 0;
  const modelFetch: typeof fetch = async (url, options) => {
    calls++;
    assert.equal(url, 'https://model.example/v1/chat/completions');
    assert.equal(options?.redirect, 'error');
    assert.equal(new Headers(options?.headers).get('Authorization'), `Bearer ${fakeKey}`);
    const body = JSON.parse(String(options?.body));
    assert.equal(body.model, 'fixture-model');
    assert.deepEqual(JSON.parse(body.messages[1].content), { source: 'sample', works });
    assert.ok(!String(options?.body).includes(fakeKey));
    const analysis: AnalysisResult = { draft, evidence: [
      { workId: '1', excerpt: '展示离线运行结果', observation: '先给出可见的效果。' },
      { workId: '2', excerpt: '编造的原文', observation: '这条证据应该被忽略。' },
    ] };
    return Response.json({ choices: [{ message: { content: `\`\`\`json\n${JSON.stringify(analysis)}\n\`\`\`` } }] });
  };
  const app = createApp(undefined, { modelFetch, demoEnabled: true });
  context.after(() => app.close());
  const run = (baseUrl = 'https://model.example/v1') => app.inject({ method: 'POST', url: '/api/topics/analyze', payload: { source: 'sample', target: { baseUrl, model: 'fixture-model' }, works } });
  assert.equal((await run()).json().code, 'MODEL_UNCONFIGURED');
  const settings = await app.inject({ method: 'PUT', url: '/api/model/settings', payload: { baseUrl: 'https://model.example/v1/', model: 'fixture-model', apiKey: fakeKey } });
  assert.deepEqual(settings.json(), { configured: true, baseUrl: 'https://model.example/v1', model: 'fixture-model' });
  assert.ok(!(await app.inject('/api/model/settings')).body.includes(fakeKey));
  assert.equal((await run('https://other-model.example/v1')).json().code, 'MODEL_CHANGED');
  const result = await run();
  assert.equal(result.statusCode, 200, result.body);
  assert.deepEqual(result.json(), { draft, evidence: [{ workId: '1', excerpt: '展示离线运行结果', observation: '先给出可见的效果。' }] });
  await app.inject({ method: 'DELETE', url: '/api/model/settings' });
  assert.equal((await run()).json().code, 'MODEL_UNCONFIGURED');
  assert.equal(calls, 1);
});

test('模型错误和重复作品各有明确返回', async (context) => {
  const app = createApp(undefined, { modelFetch: async () => new Response(null, { status: 401 }), demoEnabled: true });
  context.after(() => app.close());
  const invalidUrl = await app.inject({ method: 'PUT', url: '/api/model/settings', payload: { baseUrl: 'http://remote.example/v1', model: 'fixture-model', apiKey: 'fixture' } });
  assert.equal(invalidUrl.json().code, 'MODEL_URL');
  await app.inject({ method: 'PUT', url: '/api/model/settings', payload: { baseUrl: 'https://remote.example/v1', model: 'fixture-model', apiKey: 'fixture' } });
  const run = (items: AnalysisWork[]) => app.inject({ method: 'POST', url: '/api/topics/analyze', payload: { source: 'sample', target: { baseUrl: 'https://remote.example/v1', model: 'fixture-model' }, works: items } });
  assert.equal((await run([works[0], works[0]])).json().code, 'DUPLICATE_WORK');
  assert.equal((await run(works)).json().code, 'MODEL_AUTH');
  assert.equal((await run([works[0]])).statusCode, 400);
});

test('选题卡并发保存后可重新读取，导出保留编辑和来源链接', async (context) => {
  const directory = await mkdtemp(join(tmpdir(), 'douyin-topics-test-'));
  context.after(() => rm(directory, { recursive: true, force: true }));
  const app = createApp(undefined, { dataDirectory: directory });
  const firstId = randomUUID();
  const secondId = randomUUID();
  const reference: TopicReference = { id: '7491116687000000123', title: '可查看的参考作品', source: 'official', url: 'https://www.douyin.com/video/7491116687000000123' };
  const save = (id: string, value: TopicDraft) => app.inject({ method: 'PUT', url: `/api/topics/cards/${id}`, payload: { draft: value, references: [reference] } });
  const [first, second] = await Promise.all([save(firstId, draft), save(secondId, { ...draft, title: '另一个选题' })]);
  assert.equal(first.statusCode, 200, first.body);
  assert.equal(second.statusCode, 200, second.body);
  const edited = await save(firstId, { ...draft, opening: '编辑后的开头' });
  assert.equal(edited.json().createdAt, first.json().createdAt);
  await app.close();

  const reopened = createApp(undefined, { dataDirectory: directory });
  context.after(() => reopened.close());
  const cards = (await reopened.inject('/api/topics/cards')).json().items;
  assert.equal(cards.length, 2);
  assert.deepEqual(cards.map((card: { id: string }) => card.id), [firstId, secondId]);
  assert.equal(cards[0].draft.opening, '编辑后的开头');
  const markdown = topicMarkdown(cards[0].draft, cards[0].references);
  assert.match(markdown, /编辑后的开头/);
  assert.match(markdown, /https:\/\/www\.douyin\.com\/video\/7491116687000000123/);
  assert.ok(!String(await readFile(join(directory, 'cards.json'))).includes('apiKey'));
});

test('示例选题库和正式选题库隔离，列表从服务端分两页查询', async (context) => {
  const directory = await mkdtemp(join(tmpdir(), 'douyin-topics-paged-'));
  const live = createApp(undefined, { dataDirectory: directory });
  const demo = createApp(undefined, { dataDirectory: directory, demoEnabled: true });
  context.after(async () => { await Promise.all([live.close(), demo.close()]); await rm(directory, { recursive: true, force: true }); });
  const sample: TopicReference = { id: 'sample-1', title: '示例作品', source: 'sample', url: null };
  const saveSample = (app: typeof demo, number: number) => app.inject({ method: 'PUT', url: `/api/topics/cards/${randomUUID()}`, payload: { draft: { ...draft, title: `测试选题 ${number}` }, references: [sample] } });
  assert.equal((await saveSample(live, 0)).json().code, 'DEMO_DISABLED');
  const inserted = await Promise.all(Array.from({ length: 6 }, (_, index) => saveSample(demo, index)));
  assert.ok(inserted.every((item) => item.statusCode === 200));
  const first = (await demo.inject('/api/topics/cards')).json();
  assert.equal(first.total, 6);
  assert.equal(first.items.length, 5);
  const second = (await demo.inject(`/api/topics/cards?cursor=${first.nextCursor}`)).json();
  assert.equal(second.items.length, 1);
  assert.equal(second.nextCursor, null);
  assert.ok(!first.items.some(({ id }) => id === second.items[0].id));
  assert.deepEqual((await live.inject('/api/topics/cards')).json().items, []);
});
