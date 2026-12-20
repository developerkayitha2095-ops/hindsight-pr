import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { BUG_FIXES, DEMO_PRS, bugText } from '../lib/demo-data.ts';
import { seedDemo } from '../lib/demo.ts';
import { parseDiff, renderForLlm } from '../lib/diff.ts';
import { clearEvents } from '../lib/events.ts';
import { MockStore } from '../lib/mock-store.ts';
import { classify, settle, type MemoryRef } from '../lib/review.ts';
import type { RawFinding } from '../lib/schema.ts';

process.env.HINDSIGHT_DATA_DIR = mkdtempSync(join(tmpdir(), 'hindsight-pr-'));

test('twelve bug fixes with distinct commit ids', () => {
  assert.equal(BUG_FIXES.length, 12);
  assert.equal(new Set(BUG_FIXES.map((b) => b.sha)).size, 12);
  for (const b of BUG_FIXES) assert.match(b.sha, /^[0-9a-f]{7}$/);
});

test('every bug fix is recognised as a past bug and yields its own commit id', () => {
  const file = { path: 'a.ts', lines: [{ kind: 'add' as const, n: 1, text: 'x' }] };
  for (const b of BUG_FIXES) {
    const text = bugText(b);
    assert.equal(classify({ id: 'x', text }), 'bug', b.sha);
    const raw: RawFinding = { file: 'a.ts', line: 1, severity: 'major', category: 'c', title: 't', body: 'b', suggestedFix: null, memoryIds: ['B1'], suppressedBy: null };
    const ref: MemoryRef = { id: 'B1', kind: 'bug', text };
    assert.equal(settle([raw], [file], [ref]).findings[0]!.regressionCommit, b.sha);
  }
});

test('the three demo PRs parse and fit the model budget', () => {
  for (const p of DEMO_PRS) {
    const files = parseDiff(readFileSync(join('fixtures', `${p.name}.diff`), 'utf8'));
    assert.ok(files.length >= 1, p.name);
    assert.equal(renderForLlm(files, 8000).skipped.length, 0, p.name);
  }
});

test('seeding twice does not duplicate; reset allows it again', async () => {
  const store = new MockStore();
  assert.deepEqual(await seedDemo(store, 'repo-t'), { retained: 12, skipped: false });
  assert.deepEqual(await seedDemo(store, 'repo-t'), { retained: 0, skipped: true });
  assert.equal((await store.recall('repo-t', 'webhook idempotent duplicate credited')).length > 0, true);
  await store.resetBank('repo-t');
  await clearEvents('repo-t');
  assert.equal((await store.recall('repo-t', 'webhook idempotent duplicate credited')).length, 0);
  assert.equal((await seedDemo(store, 'repo-t')).retained, 12);
});
