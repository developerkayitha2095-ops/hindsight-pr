import assert from 'node:assert/strict';
import { test } from 'node:test';
import { agentResult, extractDiff, formatReply, reviewTurn, verdictOf } from '../lib/agent.ts';
import type { Finding, ReviewResult } from '../lib/review.ts';

const f = (severity: Finding['severity'], extra: Partial<Finding> = {}): Finding => ({
  file: 'src/a.ts', line: 3, severity, category: 'bug', title: `A ${severity} problem`, body: 'Because.', suggestedFix: null, memory: [], regressionCommit: null, ...extra,
});
const result = (findings: Finding[]): ReviewResult => ({
  memoryOn: true, memoryError: null, findings, skippedFiles: [], droppedFindings: 0, llm: { model: 'm', mode: 'strict', ms: 1 },
  recalled: [{ id: 'R1', kind: 'rejected', text: 'x' }, { id: 'B1', kind: 'bug', text: 'y' }],
  suppressed: [{ file: 'src/a.ts', line: 9, title: 'console.log in handler', by: { id: 'R1', kind: 'rejected', text: 'Rejected as noise: console.log' }, how: 'model' }],
});

const DIFF = '--- a/x.ts\n+++ b/x.ts\n@@ -1 +1,2 @@\n a\n+b\n';

test('verdict: blocker blocks, anything else warns, nothing passes', () => {
  assert.equal(verdictOf([f('blocker'), f('nit')]), 'block');
  assert.equal(verdictOf([f('major')]), 'warn');
  assert.equal(verdictOf([]), 'pass');
});

test('extractDiff: fenced, bare, and not a diff', () => {
  assert.equal(extractDiff('@Hindsight PR review this\n```diff\n' + DIFF + '```'), DIFF);
  assert.match(extractDiff('review please\ndiff --git a/x b/x\n' + DIFF) ?? '', /^diff --git/);
  assert.equal(extractDiff('hello, can you review my PR?'), null);
});

test('agentResult: verdict, numbered fix list and memory trace', () => {
  const a = agentResult(result([f('blocker', { suggestedFix: 'Use a transaction.', regressionCommit: '7c3d815' }), f('nit')]));
  assert.equal(a.verdict, 'block');
  assert.match(a.fixInstructions, /^1\. src\/a\.ts:3 A blocker problem\. Use a transaction\.\n2\. /);
  assert.deepEqual(a.memoryTrace.recalled, { rejected: 1, enforced: 0, bugs: 1 });
  assert.deepEqual(a.memoryTrace.regressions, ['7c3d815']);
  assert.equal(a.memoryTrace.hiddenByMemory[0].title, 'console.log in handler');
});

test('formatReply shows the verdict, the regression and the hidden comments', () => {
  const text = formatReply(agentResult(result([f('blocker', { regressionCommit: '7c3d815' })])), 'repo-x');
  assert.match(text, /verdict: BLOCK\*\* \(bank repo-x, memory on\)/);
  assert.match(text, /Resembles a bug fixed in 7c3d815/);
  assert.match(text, /Hidden because the team rejected them before: "console\.log in handler"/);
});

test('reviewTurn: replies to the sender with the review, picks the bank, explains when there is no diff, and reports failures', async () => {
  const sent: { text: string; to: string }[] = [];
  const turn = (content: string, review = async () => result([f('major')])) =>
    reviewTurn(review, 'repo-default')({ message: { content, senderId: 'u1' }, tools: { sendMessage: async (text, m) => void sent.push({ text, to: m[0].id }) } });

  await turn('```diff\n' + DIFF + '```');
  assert.match(sent.at(-1)!.text, /bank repo-default/);
  assert.equal(sent.at(-1)!.to, 'u1');

  await turn('bank: Repo-Other\n```diff\n' + DIFF + '```');
  assert.match(sent.at(-1)!.text, /bank repo-other/);

  await turn('hi');
  assert.match(sent.at(-1)!.text, /@mention me with a diff/);

  await turn('```diff\n' + DIFF + '```', async () => { throw new Error('Groq is down'); });
  assert.equal(sent.at(-1)!.text, 'Review failed: Groq is down');
});

test('formatReply puts each fix under its comment and does not repeat the list', () => {
  const text = formatReply(agentResult(result([f('major', { suggestedFix: 'Use a transaction.' })])), 'repo-x');
  assert.match(text, /\[MAJOR\] src\/a\.ts:3 A major problem\. Because\.\n   Fix: Use a transaction\./);
  assert.doesNotMatch(text, /Fix list/);
});
