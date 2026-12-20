import { BUG_FIXES, bugText } from './demo-data.ts';
import { logEvent, readEvents } from './events.ts';
import type { MemoryStore } from './memory.ts';

const PARALLEL = 4; // Hindsight reads each fact with an LLM (2 to 3 s each), so a few at a time

/** Put the twelve bug fixes into the bank. Skips when it was already done, so running it twice does not duplicate memories. */
export async function seedDemo(store: MemoryStore, bankId: string, opts: { force?: boolean } = {}) {
  if (!opts.force && (await readEvents(bankId)).some((e) => e.type === 'seed')) return { retained: 0, skipped: true };
  for (let i = 0; i < BUG_FIXES.length; i += PARALLEL) {
    await Promise.all(
      BUG_FIXES.slice(i, i + PARALLEL).map((b) => store.retain(bankId, bugText(b), ['bug-history', `file:${b.file}`, `commit:${b.sha}`])),
    );
  }
  await logEvent(bankId, { type: 'seed', at: new Date().toISOString(), commits: BUG_FIXES.length });
  return { retained: BUG_FIXES.length, skipped: false };
}
