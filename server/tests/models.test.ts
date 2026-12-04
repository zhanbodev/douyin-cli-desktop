import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import type { ModelProfile } from '../../shared/models.ts';
import { blankDraft } from '../../shared/topics.ts';
import { createApp } from '../app.ts';

const works = [
  { id: '1', title: '选中的第一条', text: '第一条作品的文案', publishedAt: null, likes: 3, comments: 0 },
  { id: '2', title: '选中的第二条', text: null, publishedAt: null, likes: null, comments: 2 },
];

const analysis = {
  draft: Object.fromEntries(Object.keys(blankDraft()).map((key) => [key, '模型分析'])),
  evidence: [
    { workId: '1', excerpt: '第一条作品', observation: '从第一条材料提取' },
    { workId: '2', excerpt: '虚构的引用', observation: '应当过滤' },
  ],
};

test('模型设置独立保存，测试调用不修改当前目标，更新凭据后拒绝旧目标', async (context) => {
  const originalKey = 'test-key-for-compatible';
  const replacementKey = 'replacement-test-key';
  const requests: { url: string; body: { messages?: { content: string }[] }; authorization: string | null }[] = [];
  let remoteOllama = false;
  const app = createApp(undefined, { modelFetch: async (url, options) => {
    const request = { url: String(url), body: JSON.parse(String(options?.body)), authorization: new Headers(options?.headers).get('Authorization') };
    requests.push(request);
    if (request.url.endsWith('/api/show')) return Response.json(remoteOllama ? { remote_host: 'https://ollama.com' } : { details: { family: 'qwen3' } });
    const content = request.body.messages?.[1].content.includes('connectivity check')
      ? '{"ready":true}' : JSON.stringify(analysis);
    return request.url.endsWith('/api/chat') ? Response.json({ message: { content } }) : Response.json({ choices: [{ message: { content } }] });
  } });
  context.after(() => app.close());

  const settings = () => app.inject('/api/model/settings');
  const save = (payload: object) => app.inject({ method: 'PUT', url: '/api/model/settings', payload });
  const check = (payload: object) => app.inject({ method: 'POST', url: '/api/model/test', payload });
  const analyze = ({ provider, revision }: ModelProfile) => app.inject({ method: 'POST', url: '/api/topics/analyze', payload: { source: 'official', target: { provider, revision }, works } });

  const config = { provider: 'compatible', baseUrl: 'https://model.example/v1/', model: 'test-model' };
  const saved = await save({ ...config, apiKey: originalKey });
  assert.equal(saved.statusCode, 200, saved.body);
  assert.equal(saved.json().active.baseUrl, 'https://model.example/v1');
  assert.equal(requests.length, 0);

  const ollama = { provider: 'ollama', model: 'qwen3:8b', baseUrl: 'http://127.0.0.1:11434' };
  assert.deepEqual((await check(ollama)).json(), { ok: true });
  assert.equal((await settings()).json().active.revision, saved.json().active.revision);
  assert.deepEqual(requests.map(({ url }) => url), ['http://127.0.0.1:11434/api/show', 'http://127.0.0.1:11434/api/chat']);
  assert.equal(requests[1].authorization, null);
  assert.doesNotMatch(JSON.stringify(requests), /选中的第一条|第一条作品的文案/);

  remoteOllama = true;
  assert.equal((await check(ollama)).json().code, 'MODEL_LOCAL_REQUIRED');
  assert.equal(requests.length, 3);
  assert.equal((await check({ ...ollama, baseUrl: 'https://host.example' })).json().code, 'MODEL_URL');
  remoteOllama = false;
  const ollamaSettings = (await save(ollama)).json();
  assert.equal(ollamaSettings.profiles.length, 2);
  assert.equal((await analyze(saved.json().active)).json().code, 'MODEL_CHANGED');
  const result = await analyze(ollamaSettings.active);
  assert.equal(result.statusCode, 200, result.body);
  assert.deepEqual(result.json(), { ...analysis, evidence: analysis.evidence.slice(0, 1) });

  const replaced = (await save({ ...config, apiKey: replacementKey })).json().active;
  assert.ok(replaced.revision && replaced.revision !== saved.json().active.revision);
  assert.equal((await analyze(saved.json().active)).json().code, 'MODEL_CHANGED');
  const reactivated = (await save(config)).json().active;
  assert.equal((await analyze(reactivated)).statusCode, 200);
  assert.equal(requests.at(-1)?.authorization, `Bearer ${replacementKey}`);
  assert.equal((await save({ ...config, baseUrl: 'https://unrelated.example/v1' })).json().code, 'MODEL_KEY');
  assert.doesNotMatch((await settings()).body, /(?:test-key-for-compatible|replacement-test-key)/);

  const removed = await app.inject({ method: 'DELETE', url: '/api/model/settings/ollama' });
  assert.equal(removed.json().active.revision, reactivated.revision);
  assert.equal(removed.json().profiles.length, 1);
});

test('四种 CLI 通过标准输入接收分析材料，并解析各自的输出协议', { skip: process.platform === 'win32' }, async (context) => {
  const directory = await mkdtemp(join(tmpdir(), 'douyin-model-test-'));
  const variables = {
    codex: 'DOUYIN_DESK_CODEX_PATH',
    deepseek: 'DOUYIN_DESK_DSH_PATH',
    claude: 'DOUYIN_DESK_CLAUDE_PATH',
    opencode: 'DOUYIN_DESK_OPENCODE_PATH',
  };
  const original = Object.fromEntries(Object.values(variables).map((name) => [name, process.env[name]]));
  const app = createApp();
  context.after(async () => {
    for (const [name, value] of Object.entries(original)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
    await app.close();
    await rm(directory, { recursive: true, force: true });
  });

  const fakeKey = 'fixture-dsh-key';
  for (const [provider, variable] of Object.entries(variables)) {
    const model = provider === 'opencode' ? 'fixture/model' : 'fixture-model';
    const path = join(directory, provider);
    await writeFile(path, `#!/usr/bin/env node
const assert = require('node:assert/strict');
const fs = require('node:fs');
const args = process.argv.slice(2);
const prompt = fs.readFileSync(0, 'utf8');
const checking = prompt.includes('connectivity check');
const result = checking ? '{"ready":true}' : ${JSON.stringify(JSON.stringify(analysis))};
assert.ok(!args.join(' ').includes('选中的第一条'));
const provider = ${JSON.stringify(provider)};
if (provider !== 'deepseek') assert.equal(process.env.DEEPSEEK_API_KEY, undefined);
if (checking) assert.ok(!prompt.includes('选中的第一条'));
else assert.ok(prompt.includes('第一条作品的文案'));
switch (provider) {
  case 'codex':
    assert.ok(args.includes('--sandbox') && args.includes('read-only'));
    assert.ok(args.includes('--model=fixture-model'));
    fs.writeFileSync(args[args.indexOf('--output-last-message') + 1], result);
    break;
  case 'deepseek': {
    assert.equal(process.env.DEEPSEEK_API_KEY, ${JSON.stringify(fakeKey)});
    assert.notEqual(process.env.DSH_HOME, process.env.HOME);
    assert.ok(args.includes('headless') && args.includes('read-only'));
    const overlay = fs.readFileSync(args[args.indexOf('--patch') + 1], 'utf8');
    assert.ok(overlay.includes('model: "fixture-model"') && overlay.includes('tool-bash'));
    console.log(result);
    break;
  }
  case 'claude':
    assert.ok(args.includes('--no-session-persistence') && args.includes('--strict-mcp-config'));
    assert.equal(args[args.indexOf('--tools') + 1], '');
    console.log(JSON.stringify({ type: 'result', is_error: false, result }));
    break;
  case 'opencode':
    assert.equal(JSON.parse(process.env.OPENCODE_CONFIG_CONTENT).permission['*'], 'deny');
    console.log(JSON.stringify({type: 'step_start'}));
    console.log(JSON.stringify({type: 'text', part: { text: result }}));
    break;
}
`, { mode: 0o700 });
    process.env[variable] = path;
    const payload = { provider, model, ...(provider === 'deepseek' ? { apiKey: fakeKey } : {}) };
    const check = await app.inject({ method: 'POST', url: '/api/model/test', payload });
    assert.equal(check.statusCode, 200, check.body);
    const settings = await app.inject({ method: 'PUT', url: '/api/model/settings', payload });
    assert.equal(settings.statusCode, 200, settings.body);
    assert.doesNotMatch(settings.body, /fixture-dsh-key/);
    const { revision } = settings.json().active;
    const result = await app.inject({ method: 'POST', url: '/api/topics/analyze', payload: { source: 'official', target: { provider, revision }, works } });
    assert.equal(result.statusCode, 200, result.body);
    assert.deepEqual(result.json(), { ...analysis, evidence: analysis.evidence.slice(0, 1) });
  }

  process.env.DOUYIN_DESK_CODEX_PATH = join(directory, 'missing');
  const missing = await app.inject({ method: 'POST', url: '/api/model/test', payload: { provider: 'codex', model: '' } });
  assert.equal(missing.statusCode, 503);
  assert.equal(missing.json().code, 'MODEL_CLI_MISSING');
});
