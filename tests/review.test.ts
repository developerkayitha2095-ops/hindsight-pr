import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseDiff } from '../lib/diff.ts';
import { classify, recallMemory, settle, similar, type MemoryRef } from '../lib/review.ts';
import type { Hit, MemoryStore } from '../lib/memory.ts';
import type { RawFinding } from '../lib/schema.ts';
import { readFileSync } from 'node:fs';

const files = parseDiff(readFileSync(new URL('../fixtures/sample.diff', import.meta.url), 'utf8'));
const FILE = 'src/webhooks/payments.ts';

const refs: MemoryRef[] = [
  { id: 'R1', kind: 'rejected', text: 'The team rejects console.log statements in webhook handlers as noise because they use a structured logger' },
  { id: 'E1', kind: 'enforced', text: 'Idempotent webhooks: All webhook handlers must be idempotent.' },
  { id: 'B1', kind: 'bug', text: 'Bug fix a1b2c3d addressed a payment webhook processed twice by implementing idempotency' },
];

const raw = (over: Partial<RawFinding>): RawFinding => ({
  file: FILE, line: 16, severity: 'nit', category: 'logging', title: 'Avoid console.log in webhook handler',
  body: 'b', suggestedFix: null, memoryIds: [], suppressedBy: null, ...over,
});

test('classify: tags first, wording as a fallback, rejected before bug', () => {
  assert.equal(classify({ id: '1', text: 'x', tags: ['rejected'] }), 'rejected');
  assert.equal(classify({ id: '1', text: 'x', tags: ['bug-history'] }), 'bug');
  assert.equal(classify({ id: '1', text: 'The team rejects console.log statements as noise' }), 'rejected');
  assert.equal(classify({ id: '1', text: 'Rejected as noise: suggestion to fix variable names' }), 'rejected');
  assert.equal(classify({ id: '1', text: 'Bug fix a1b2c3d addressed a payment webhook processed twice' }), 'bug');
  assert.equal(classify({ id: '1', text: 'All handlers must validate input' }), 'enforced');
});

test('similar: same topic matches, different topic does not', () => {
  assert.ok(similar('logging Avoid console.log in webhook handler', refs[0].text));
  assert.ok(!similar('idempotency Missing idempotency check in webhook handler', refs[0].text));
});

test('settle: the model flags a rejected comment -> suppressed and counted', () => {
  const r = settle([raw({ suppressedBy: 'R1' })], files, refs);
  assert.equal(r.findings.length, 0);
  assert.equal(r.suppressed.length, 1);
  assert.equal(r.suppressed[0].by.id, 'R1');
  assert.equal(r.suppressed[0].how, 'model');
});

test('settle: the model forgot to flag it -> similarity net still suppresses', () => {
  const r = settle([raw({})], files, refs);
  assert.equal(r.suppressed[0].how, 'similarity');
});

test('settle: blockers are never hidden, even when flagged', () => {
  const r = settle([raw({ severity: 'blocker', suppressedBy: 'R1' })], files, refs);
  assert.equal(r.findings.length, 1);
  assert.equal(r.suppressed.length, 0);
});

test('settle: an enforced rule beats a rejection on the same comment', () => {
  const r = settle([raw({ memoryIds: ['E1'], suppressedBy: 'R1' })], files, refs);
  assert.equal(r.findings.length, 1);
});

test('settle: past bug gives a regression commit; unknown memory ids are ignored', () => {
  const r = settle([raw({ severity: 'major', category: 'idempotency', title: 'Not idempotent', memoryIds: ['E1', 'B1', 'Z9'] })], files, refs);
  assert.equal(r.findings[0].regressionCommit, 'a1b2c3d');
  assert.deepEqual(r.findings[0].memory.map((m) => m.id), ['E1', 'B1']);
});

test('settle: bad anchors are snapped or dropped, results sorted by severity', () => {
  const r = settle(
    [raw({ severity: 'minor', category: 'x', title: 'one', line: 999 }), raw({ file: 'nope.ts', category: 'y', title: 'two' }), raw({ severity: 'major', category: 'z', title: 'three', line: 18 })],
    files,
    [],
  );
  assert.equal(r.dropped, 1);
  assert.deepEqual(r.findings.map((f) => f.title), ['three', 'one']);
  assert.equal(r.findings[1].line, 28); // 999 snapped to the last changed line
});

test('recallMemory: bug slots go to the bugs most like the code, not to whatever the other queries returned', async () => {
  const bug = (id: string, sha: string): Hit => ({ id, text: `Bug fix ${sha}: something broke. Root cause: x. Fix: y.` });
  const unrelated = ['u1', 'u2', 'u3', 'u4'].map((id, i) => bug(id, `111111${i}`));
  const store = {
    recall: async (_b: string, q: string) => (q.startsWith('Past bugs') ? [bug('close', '9999999')] : unrelated),
    directives: async () => [],
  } as unknown as MemoryStore;
  const refs = await recallMemory(store, 'bank', files);
  assert.equal(refs.find((r) => r.id === 'B1')?.text.includes('9999999'), true);
  assert.equal(refs.filter((r) => r.kind === 'bug').length, 3);
});

test('settle: cites a recalled past bug by wording when the model forgets memoryIds, and only then', async () => {
  const { BUG_FIXES, bugText } = await import('../lib/demo-data.ts');
  const all: MemoryRef[] = BUG_FIXES.map((b, i) => ({ id: `B${i + 1}`, kind: 'bug', text: bugText(b) }));
  const three = ['a1b2c3d', '91ad4c7', 'f4c20d8'].map((sha) => all.find((b) => b.text.includes(sha))!); // what recall might return
  const cite = (bugs: MemoryRef[], category: string, title: string, body: string) =>
    settle([raw({ severity: 'major', category, title, body })], files, bugs).findings[0].regressionCommit;
  // wording from real model runs
  for (const bugs of [all, three]) {
    assert.equal(cite(bugs, 'idempotency', 'Missing idempotency for refunds', 'Repeated webhook deliveries could cause double refunds because the handler lacks deduplication logic.'), 'a1b2c3d');
    assert.equal(cite(bugs, 'idempotency', 'Handler is not idempotent nor deduplicates events', 'Repeated webhook calls can cause multiple refunds because no check against a unique event ID is performed.'), 'a1b2c3d');
    assert.equal(cite(bugs, 'validation', 'No webhook payload validation', 'The code trusts req.body fields without checking existence or types, which can cause crashes or invalid refunds.'), null);
    assert.equal(cite(bugs, 'typing', "Use of any for request/response", 'Handler signature uses any, violating team rule E4 and losing type safety.'), null);
    assert.equal(cite(bugs, 'logging', 'Console.log in production code', 'Direct console.log may clutter logs; use structured logger instead.'), null);
  }
});
