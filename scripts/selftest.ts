// Stage 1 proof that memory works: retain -> recall -> directive -> mental model.
// Real:  npm run selftest        Offline:  npm run selftest:mock
import { createStore } from '../lib/memory.ts';

const BANK = 'selftest-bank'; // throwaway; the demo bank (repo-ledgerly-api) stays clean
const store = createStore({ mock: process.argv.includes('--mock') });
let failed = 0;

async function step(label: string, fn: () => Promise<string>) {
  const t = Date.now();
  try {
    const detail = await fn();
    console.log(`PASS  ${label} (${Date.now() - t} ms)${detail ? '\n        ' + detail : ''}`);
  } catch (err) {
    failed++;
    const e = err as { message?: string; statusCode?: number; details?: unknown };
    console.log(`FAIL  ${label}\n        ${e.statusCode ?? ''} ${e.message ?? err}`);
    if (e.details) console.log('        ' + JSON.stringify(e.details).slice(0, 300));
  }
}

console.log(`Mode: ${store.mode.toUpperCase()}${store.mode === 'mock' ? ' (nothing is sent to Hindsight)' : ''}\n`);

await step('create bank', async () => {
  await store.ensureBank(BANK);
  return BANK;
});

await step('retain: a rejected nitpick', async () => {
  await store.retain(
    BANK,
    'Rejected as noise: console.log statements in webhook handlers. Reason: the team uses a structured logger, so this comment is not useful.',
    ['feedback', 'rejected', 'category:logging'],
  );
  return '';
});

await step('retain: a past bug fix', async () => {
  await store.retain(
    BANK,
    'Bug fix a1b2c3d: payment webhook processed twice because the handler was not idempotent. Fixed by storing the event id before processing.',
    ['bug-history'],
  );
  return '';
});

await step('recall: what does the team reject?', async () => {
  const hits = await store.recall(BANK, 'What does the team reject as noise in code reviews?');
  if (!hits.some((h) => /console|log/i.test(h.text))) {
    throw new Error(`recalled ${hits.length} memories, none about console.log`);
  }
  return `${hits.length} memories, top: "${hits[0].text.slice(0, 90)}"`;
});

await step('recall: a bug that looks similar', async () => {
  const hits = await store.recall(BANK, 'Is there a past bug about webhooks being processed twice?');
  if (!hits.some((h) => /webhook|idempot/i.test(h.text))) {
    throw new Error(`recalled ${hits.length} memories, none about the webhook bug`);
  }
  return `top: "${hits[0].text.slice(0, 90)}"`;
});

await step('directive: Always Enforce', async () => {
  await store.addDirective(BANK, 'Idempotent webhooks', 'All webhook handlers must be idempotent.');
  const rules = await store.directives(BANK);
  if (!rules.some((r) => r.name === 'Idempotent webhooks')) throw new Error('directive not found after creating it');
  return `${rules.length} directive(s) in bank`;
});

await step('mental model: Team Coding Constitution', async () => {
  const c = await store.constitution(BANK);
  return c.content
    ? `content:\n${c.content.slice(0, 400)}`
    : 'created; Hindsight fills it in the background, so it is empty for now (normal)';
});

console.log(failed ? `\n${failed} step(s) FAILED` : '\nAll steps passed');
process.exit(failed ? 1 : 0);
