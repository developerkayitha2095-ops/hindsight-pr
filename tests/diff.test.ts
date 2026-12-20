import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { findFile, nearestAdded, parseDiff, renderForLlm } from '../lib/diff.ts';

const sample = readFileSync(new URL('../fixtures/sample.diff', import.meta.url), 'utf8');

test('parseDiff reads path, new-file line numbers and strips the +/- marker', () => {
  const [f, ...rest] = parseDiff(sample);
  assert.equal(rest.length, 0);
  assert.equal(f.path, 'src/webhooks/payments.ts');
  const adds = f.lines.filter((l) => l.kind === 'add');
  assert.equal(adds.length, 16);
  assert.equal(adds[0].n, 13); // hunk is @@ -10,3 +10,19 @@: three context lines, then the first added line is 13
  const log = adds.find((l) => l.text.includes('console.log'));
  assert.equal(log?.text, "  console.log('payment webhook received', event);");
});

test('parseDiff skips lockfiles, deleted files and delete-only changes', () => {
  const lock = 'diff --git a/package-lock.json b/package-lock.json\n--- a/package-lock.json\n+++ b/package-lock.json\n@@ -1,1 +1,2 @@\n a\n+b\n';
  const gone = 'diff --git a/x.ts b/x.ts\ndeleted file mode 100644\n--- a/x.ts\n+++ /dev/null\n@@ -1,1 +0,0 @@\n-a\n';
  const onlyDel = 'diff --git a/y.ts b/y.ts\n--- a/y.ts\n+++ b/y.ts\n@@ -1,2 +1,1 @@\n a\n-b\n';
  assert.deepEqual(parseDiff(lock + gone + onlyDel), []);
});

test('nearestAdded snaps to a changed line', () => {
  const f = parseDiff(sample)[0];
  assert.equal(nearestAdded(f, 2), 13);
  assert.equal(nearestAdded(f, 200), 28);
  assert.equal(nearestAdded(f, 16), 16);
});

test('findFile accepts a path with the directories left off', () => {
  const files = parseDiff(sample);
  assert.ok(findFile(files, 'src/webhooks/payments.ts'));
  assert.ok(findFile(files, 'webhooks/payments.ts'));
  assert.equal(findFile(files, 'src/other.ts'), undefined);
});

test('renderForLlm shows line numbers and respects the size budget', () => {
  const files = parseDiff(sample);
  const out = renderForLlm(files, 100000);
  assert.match(out.text, /### src\/webhooks\/payments\.ts/);
  assert.match(out.text, /L16: \+   console\.log/);

  const two = [files[0], { ...files[0], path: 'second.ts' }];
  const budget = renderForLlm([files[0]], 100000).text.length + 10;
  const small = renderForLlm(two, budget);
  assert.deepEqual(small.included, ['src/webhooks/payments.ts']);
  assert.deepEqual(small.skipped, ['second.ts']);

  const huge = renderForLlm(files, 200); // one file bigger than the budget: top of it is still reviewed
  assert.deepEqual(huge.included, ['src/webhooks/payments.ts']);
  assert.match(huge.text, /\[diff truncated\]/);
});
