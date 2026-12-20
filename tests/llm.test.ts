// Runs lib/llm.ts and the full review against a fake Groq (OpenAI-compatible) server on localhost.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import { z } from 'zod';
import { askJson, parseJson } from '../lib/llm.ts';
import { MockStore } from '../lib/mock-store.ts';
import { reviewDiff } from '../lib/review.ts';
import { parseDiff } from '../lib/diff.ts';

type Call = { model: string; format: string; user: string };
let server: Server;
let calls: Call[] = [];
let handler: (call: Call, res: ServerResponse) => void = () => {};

const ok = (res: ServerResponse, content: string) => {
  res.writeHead(200, { 'content-type': 'application/json' });
  res.end(JSON.stringify({ id: 'x', object: 'chat.completion', created: 0, model: 'm', choices: [{ index: 0, finish_reason: 'stop', message: { role: 'assistant', content } }] }));
};
const fail = (res: ServerResponse, status: number) => {
  res.writeHead(status, { 'content-type': 'application/json', 'x-should-retry': 'false' });
  res.end(JSON.stringify({ error: { message: `fake ${status}`, type: 'e' } }));
};

before(async () => {
  server = createServer((req: IncomingMessage, res: ServerResponse) => {
    let raw = '';
    req.on('data', (c) => (raw += c));
    req.on('end', () => {
      const b = JSON.parse(raw);
      const call = { model: b.model, format: b.response_format.type, user: b.messages[1].content };
      calls.push(call);
      handler(call, res);
    });
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  process.env.GROQ_BASE_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1`;
  process.env.GROQ_API_KEY = 'test-key';
  process.env.GROQ_PRIMARY_MODEL = 'primary';
  process.env.GROQ_FALLBACK_MODEL = 'fallback';
});
after(() => server.close());

const schema = z.object({ findings: z.array(z.unknown()) });
const run = () => askJson('sys', 'user', schema, {});

test('parseJson strips <think> blocks, code fences and chatter', () => {
  assert.deepEqual(parseJson('<think>{"a":0} hmm</think>```json\n{"findings":[]}\n```'), { findings: [] });
  assert.deepEqual(parseJson('Sure! {"findings":[1]} Done.'), { findings: [1] });
  assert.throws(() => parseJson('<think>never closed {"a":1}'));
});

test('happy path: primary model, strict schema', async () => {
  calls = [];
  handler = (_c, res) => ok(res, '{"findings":[]}');
  const r = await run();
  assert.deepEqual([r.model, r.mode], ['primary', 'schema']);
});

test('model not found (404) -> falls back to the second model', async () => {
  calls = [];
  handler = (c, res) => (c.model === 'primary' ? fail(res, 404) : ok(res, '{"findings":[]}'));
  const r = await run();
  assert.equal(r.model, 'fallback');
  assert.deepEqual(calls.map((c) => c.model), ['primary', 'fallback']);
});

test('rate limited (429) -> falls back without trying plain JSON mode on the same model', async () => {
  calls = [];
  handler = (c, res) => (c.model === 'primary' ? fail(res, 429) : ok(res, '{"findings":[]}'));
  const r = await run();
  assert.equal(r.model, 'fallback');
  assert.equal(calls.filter((c) => c.model === 'primary').length, 1);
});

test('schema refused (400) -> plain JSON mode on the same model, messy output accepted', async () => {
  calls = [];
  handler = (c, res) => (c.format === 'json_schema' ? fail(res, 400) : ok(res, '<think>x</think>```json\n{"findings":[]}\n```'));
  const r = await run();
  assert.deepEqual([r.model, r.mode], ['primary', 'object']);
});

test('unusable output -> tries again instead of crashing', async () => {
  calls = [];
  let n = 0;
  handler = (_c, res) => ok(res, n++ === 0 ? 'I cannot do that' : '{"findings":[]}');
  const r = await run();
  assert.equal(r.mode, 'object');
});

test('everything fails -> one error listing every attempt', async () => {
  handler = (_c, res) => fail(res, 404);
  await assert.rejects(run, /primary \(schema\): 404[\s\S]*fallback \(schema\): 404/);
});

test('401 -> a plain message about the key, no retries', async () => {
  calls = [];
  handler = (_c, res) => fail(res, 401);
  await assert.rejects(run, /rejected the API key/);
  assert.equal(calls.length, 1);
});

test('full review with memory ON vs OFF (fake Groq, mock memory)', async () => {
  const diff = readFileSync(new URL('../fixtures/sample.diff', import.meta.url), 'utf8');
  const lineOf = (needle: string) => parseDiff(diff)[0].lines.find((l) => l.text.includes(needle))!.n!;
  const store = new MockStore();
  await store.retain('b', 'Rejected as noise: console.log statements in webhook handlers. Reason: the team uses a structured logger.', ['rejected']);
  await store.retain('b', 'Bug fix a1b2c3d: payment webhook processed twice because the handler was not idempotent.', ['bug-history']);
  await store.addDirective('b', 'Idempotent webhooks', 'All webhook handlers must be idempotent.');

  const mk = (over: object) => ({ file: 'src/webhooks/payments.ts', category: 'c', body: 'b', suggestedFix: null, memoryIds: [], suppressedBy: null, ...over });
  const findings = [
    mk({ line: lineOf('console.log'), severity: 'nit', title: 'Remove console.log', category: 'logging', suppressedBy: 'R1' }),
    mk({ line: lineOf('SELECT'), severity: 'blocker', title: 'SQL injection', category: 'security' }),
    mk({ line: lineOf('creditCustomer(event)'), severity: 'major', title: 'Webhook is not idempotent', category: 'idempotency', memoryIds: ['E1', 'B1'] }),
    mk({ line: lineOf('const d ='), severity: 'nit', title: 'Rename d', category: 'naming' }),
  ];
  calls = [];
  handler = (_c, res) => ok(res, JSON.stringify({ findings }));

  const on = await reviewDiff(store, 'b', diff, { memory: true });
  assert.match(calls[0].user, /TEAM MEMORY[\s\S]*R1: .*console\.log[\s\S]*E1: .*idempotent[\s\S]*B1: .*a1b2c3d/);
  assert.deepEqual(on.findings.map((f) => f.title), ['SQL injection', 'Webhook is not idempotent', 'Rename d']);
  assert.equal(on.suppressed.length, 1);
  assert.equal(on.suppressed[0].by.id, 'R1');
  assert.equal(on.findings[1].regressionCommit, 'a1b2c3d');

  const off = await reviewDiff(store, 'b', diff, { memory: false });
  assert.doesNotMatch(calls[1].user, /TEAM MEMORY/);
  assert.equal(off.recalled.length, 0);
});

test('Hindsight failing still gives a review, with the problem reported', async () => {
  const diff = readFileSync(new URL('../fixtures/sample.diff', import.meta.url), 'utf8');
  const broken = new MockStore();
  broken.recall = async () => { throw new Error('hindsight is down'); };
  handler = (_c, res) => ok(res, '{"findings":[]}');
  const r = await reviewDiff(broken, 'b', diff, { memory: true });
  assert.equal(r.memoryError, 'hindsight is down');
  assert.equal(r.findings.length, 0);
});
