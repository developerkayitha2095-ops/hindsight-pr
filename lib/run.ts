import { logEvent } from './events.ts';
import type { MemoryStore } from './memory.ts';
import { reviewDiff } from './review.ts';

/** One review, remembered in the event log so the timeline, counters and learning curve can show it. */
export async function reviewLogged(store: MemoryStore, bankId: string, diff: string, memory: boolean, label: string | null | undefined, compare = false) {
  const result = await reviewDiff(store, bankId, diff, { memory });
  await logEvent(bankId, {
    type: 'review',
    at: new Date().toISOString(),
    label: label ?? null,
    compare,
    memory: result.memoryOn && !result.memoryError,
    findings: result.findings.length,
    suppressed: result.suppressed.length,
    regressions: result.findings.filter((f) => f.regressionCommit).length,
    model: result.llm.model,
  });
  return result;
}
