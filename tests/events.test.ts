// On Vercel the project folder is read-only: review history must go to the temp folder instead.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { clearEvents, logEvent, readEvents } from '../lib/events.ts';

test('VERCEL set: events are written under the temp folder and read back', async () => {
  delete process.env.HINDSIGHT_DATA_DIR;
  process.env.VERCEL = '1';
  const bank = `repo-events-test-${process.pid}`;
  try {
    await logEvent(bank, { type: 'seed', at: '2026-12-22T00:00:00Z', commits: 12 });
    assert.equal((await readEvents(bank)).length, 1);
    assert.ok(existsSync(join(tmpdir(), 'hindsight-pr-data', `${bank}.jsonl`)));
  } finally {
    await clearEvents(bank);
    delete process.env.VERCEL;
  }
});
