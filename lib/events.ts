import { appendFile, mkdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** What the UI shows as the timeline and counters. Hindsight holds the memory; this holds the history of using it. */
export type AppEvent =
  | { type: 'review'; at: string; label: string | null; compare: boolean; memory: boolean; findings: number; suppressed: number; regressions: number; model: string }
  | { type: 'seed'; at: string; commits: number }
  | { type: 'feedback'; at: string; decision: 'accept' | 'reject' | 'enforce'; title: string; category: string; reason: string | null };

// HINDSIGHT_DATA_DIR lets the tests write somewhere else. Vercel's project folder is read-only, only the temp folder is writable.
// shortcut: temp files belong to one server instance and vanish when it stops, so the timeline can be partial there; use a database to keep it.
const dir = () => process.env.HINDSIGHT_DATA_DIR ?? (process.env.VERCEL ? join(tmpdir(), 'hindsight-pr-data') : join(process.cwd(), '.data'));
const file = (bankId: string) => join(dir(), `${bankId}.jsonl`);

export async function logEvent(bankId: string, e: AppEvent): Promise<void> {
  await mkdir(dir(), { recursive: true });
  await appendFile(file(bankId), JSON.stringify(e) + '\n');
}

export async function readEvents(bankId: string): Promise<AppEvent[]> {
  let raw: string;
  try {
    raw = await readFile(file(bankId), 'utf8');
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw err;
  }
  // A half-written last line (crash mid-append) is skipped instead of breaking the page.
  return raw.split('\n').flatMap((l) => {
    try {
      return l ? [JSON.parse(l) as AppEvent] : [];
    } catch {
      return [];
    }
  });
}

export const clearEvents = (bankId: string) => rm(file(bankId), { force: true });
