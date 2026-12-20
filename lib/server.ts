import { BadInput } from './api.ts';
import { parseDiff } from './diff.ts';
import { createStore, type MemoryStore } from './memory.ts';
import { reviewLogged } from './run.ts';

const g = globalThis as unknown as { __store?: MemoryStore; __banks?: Set<string> };

/** One store for the whole server process (Next dev reloads modules, globalThis survives), with the bank created on first use. */
export async function storeFor(bankId: string): Promise<MemoryStore> {
  const store = (g.__store ??= createStore());
  const banks = (g.__banks ??= new Set());
  if (!banks.has(bankId)) {
    await store.ensureBank(bankId);
    banks.add(bankId);
  }
  return store;
}

/** After a reset: the bank no longer exists, so the next storeFor() must create it again. */
export const forgetBank = (bankId: string) => g.__banks?.delete(bankId);

/** One review through the shared store, remembered in the event log. */
export async function reviewAndLog(bankId: string, diff: string, memory: boolean, label: string | null | undefined, compare = false) {
  const files = parseDiff(diff);
  if (!files.length) throw new BadInput('No added lines found. Paste a unified diff (the output of git diff) that adds code.');
  return { files, result: await reviewLogged(await storeFor(bankId), bankId, diff, memory, label, compare) };
}
