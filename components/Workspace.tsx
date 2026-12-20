'use client';
import { Eye, EyeOff, FilePlus2, GitCompare, Loader2, Pencil, Play, TriangleAlert } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { AppEvent } from '../lib/events.ts';
import type { Finding, ReviewResult } from '../lib/review.ts';
import { DEMO_BANK, DEMO_PRS } from '../lib/demo-data.ts';
import { getJson, postJson } from './client.ts';
import { CompareView } from './CompareView.tsx';
import type { DemoAction } from './DemoPanel.tsx';
import { DiffView } from './DiffView.tsx';
import { MemoryPanel } from './MemoryPanel.tsx';
import { Sidebar } from './Sidebar.tsx';
import type { Decision, ReviewResponse, TraceEntry } from './types.ts';

const DEFAULT_BANK = DEMO_BANK;
const store = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode: the app still works, it just forgets */ } },
};

function traceFor(r: ReviewResult, bankId: string): Omit<TraceEntry, 'id' | 'at'>[] {
  if (!r.memoryOn) return [{ kind: 'recall', text: 'Memory is off', detail: 'The reviewer saw only the diff, with no team history.' }];
  const out: Omit<TraceEntry, 'id' | 'at'>[] = [];
  if (r.memoryError) out.push({ kind: 'warn', text: 'Memory was skipped', detail: `Hindsight failed, so this review ran without it: ${r.memoryError}` });
  else {
    const n = (k: string) => r.recalled.filter((m) => m.kind === k).length;
    out.push({ kind: 'recall', text: `Recalled ${r.recalled.length} memories from ${bankId}`, detail: `${n('rejected')} rejected as noise, ${n('enforced')} enforced rules, ${n('bug')} past bugs` });
  }
  for (const s of r.suppressed) out.push({ kind: 'hide', text: `Hid a comment: ${s.title}`, detail: `Matched what the team rejected earlier. ${s.by.text}` });
  for (const f of r.findings) {
    if (f.regressionCommit) out.push({ kind: 'flag', text: `Flagged a regression: ${f.title}`, detail: `Resembles the bug fixed in ${f.regressionCommit}.` });
    else if (f.memory.length) out.push({ kind: 'flag', text: `Raised because of a team rule: ${f.title}`, detail: f.memory[0]!.text });
  }
  return out;
}

export function Workspace() {
  const [banks, setBanks] = useState([DEFAULT_BANK]);
  const [bankId, setBankId] = useState(DEFAULT_BANK);
  const [diff, setDiff] = useState('');
  const [memoryOn, setMemoryOn] = useState(true);
  const [data, setData] = useState<ReviewResponse | null>(null);
  const [cmp, setCmp] = useState<{ files: ReviewResponse['files']; off: ReviewResult; on: ReviewResult } | null>(null);
  const [label, setLabel] = useState<string | null>(null);
  const [demoActive, setDemoActive] = useState<DemoAction | null>(null);
  const [runId, setRunId] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [events, setEvents] = useState<AppEvent[]>([]);
  const [mode, setMode] = useState<'real' | 'mock' | null>(null);
  const [trace, setTrace] = useState<TraceEntry[]>([]);
  const [modelVersion, setModelVersion] = useState(0);
  const traceId = useRef(0);
  const scroller = useRef<HTMLDivElement>(null);

  const log = useCallback((entries: Omit<TraceEntry, 'id' | 'at'>[]) => {
    setTrace((t) => [...t, ...entries.map((e) => ({ ...e, id: ++traceId.current, at: Date.now() }))]);
  }, []);

  const loadEvents = useCallback(async (id: string) => {
    try {
      const r = await getJson<{ events: AppEvent[]; mode: 'real' | 'mock' }>(`/api/events?bankId=${id}`);
      setEvents(r.events);
      setMode(r.mode);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  // Restore saved repositories after the first render so server and browser HTML match.
  useEffect(() => {
    try {
      const saved = JSON.parse(store.get('hpr.banks') ?? 'null');
      if (Array.isArray(saved) && saved.length && saved.every((s) => typeof s === 'string')) setBanks(saved);
    } catch { /* corrupt value: keep the default */ }
    const last = store.get('hpr.bank');
    if (last) setBankId(last);
  }, []);

  useEffect(() => {
    void loadEvents(bankId);
  }, [bankId, loadEvents]);

  // A new review starts at the top, not wherever the last one was scrolled to.
  useEffect(() => {
    scroller.current?.scrollTo({ top: 0 });
  }, [runId, cmp]);

  function pick(id: string) {
    setBankId(id);
    store.set('hpr.bank', id);
    setData(null);
    setCmp(null);
    setTrace([]);
    setError(null);
  }
  function add(id: string) {
    const next = banks.includes(id) ? banks : [...banks, id];
    setBanks(next);
    store.set('hpr.banks', JSON.stringify(next));
    pick(id);
  }

  async function loadSample(name = 'sample') {
    setError(null);
    try {
      setDiff((await getJson<{ diff: string }>(`/api/sample?name=${name}`)).diff);
      setLabel(name === 'sample' ? 'Sample PR' : null);
      setData(null);
      setCmp(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  /** Runs one review (or both, for compare) and records what memory did in the live trace. */
  async function run(opts: { diff?: string; label?: string | null; compare?: boolean } = {}) {
    const text = opts.diff ?? diff;
    const lbl = opts.label === undefined ? label : opts.label;
    setBusy(true);
    setError(null);
    try {
      if (opts.compare) {
        const r = await postJson<{ files: ReviewResponse['files']; off: ReviewResult; on: ReviewResult }>('/api/compare', { bankId, diff: text, label: lbl });
        setData(null);
        setCmp(r);
        log([{ kind: 'recall', text: 'Compared without and with memory', detail: `${r.off.findings.length} comments without memory, ${r.on.findings.length} with it.` }, ...traceFor(r.on, bankId)]);
      } else {
        const r = await postJson<ReviewResponse>('/api/review', { bankId, diff: text, memory: memoryOn, label: lbl });
        setCmp(null);
        setData(r);
        setRunId((n) => n + 1);
        log(traceFor(r.result, bankId));
      }
      void loadEvents(bankId);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function demo(a: DemoAction) {
    setError(null);
    setDemoActive(a);
    setBusy(true);
    try {
      if (a === 'load') {
        add(DEMO_BANK);
        await postJson('/api/demo', { bankId: DEMO_BANK, action: 'load' });
      } else if (a === 'seed') {
        const r = await postJson<{ retained: number; skipped: boolean }>('/api/demo', { bankId, action: 'seed' });
        log([{ kind: 'retain', text: r.skipped ? 'Bug history was already ingested' : `Ingested ${r.retained} past bug fixes`, detail: r.skipped ? 'Nothing added, so no duplicates.' : 'Each fix is now a memory with its commit id.' }]);
      } else if (a === 'reset') {
        await postJson('/api/demo', { bankId, action: 'reset' });
        setData(null);
        setCmp(null);
        setTrace([]);
        setModelVersion((v) => v + 1);
      } else {
        const n = Number(a.slice(2));
        const pr = DEMO_PRS.find((p) => p.n === n)!;
        const { diff: text } = await getJson<{ diff: string }>(`/api/sample?name=${pr.name}`);
        setDiff(text);
        setLabel(`PR #${n}`);
        await run({ diff: text, label: `PR #${n}` });
        return;
      }
      if (a !== 'load') await loadEvents(bankId); // 'load' switches banks, and the bank effect reloads the events
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setDemoActive(null);
      setBusy(false);
    }
  }

  function saved(d: Decision, f: Finding, reason: string | null) {
    const verb = { accept: 'Accepted', reject: 'Rejected as noise', enforce: 'Always enforced' }[d];
    log([{ kind: 'retain', text: `${verb}: ${f.title}`, detail: reason ?? 'Retained in Hindsight' }]);
    void loadEvents(bankId);
    setModelVersion((v) => v + 1);
  }

  const reviewing = data !== null || cmp !== null;
  return (
    <div className="min-h-dvh lg:grid lg:h-dvh lg:grid-cols-[17rem_minmax(0,1fr)_27rem] lg:overflow-hidden">
      <Sidebar banks={banks} bankId={bankId} events={events} mode={mode} busy={busy} demoActive={demoActive} onSelect={pick} onAdd={add} onDemo={demo} />

      <main className="flex min-h-[70dvh] min-w-0 flex-col lg:min-h-0">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3">
          <div className="min-w-0">
            <h2 className="font-semibold">{cmp ? 'Compare' : reviewing ? (label ? `Review: ${label}` : 'Review') : 'New review'}</h2>
            <p className="truncate text-xs text-muted">{bankId}</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div role="group" aria-label="Memory" className="flex rounded-md border border-line bg-panel p-0.5 text-[13px] font-medium">
              <Seg on={!memoryOn} onClick={() => setMemoryOn(false)} icon={EyeOff} label="Memory off" />
              <Seg on={memoryOn} onClick={() => setMemoryOn(true)} icon={Eye} label="Memory on" />
            </div>
            {reviewing && (
              <button type="button" onClick={() => { setData(null); setCmp(null); }} className="inline-flex items-center gap-1.5 rounded border border-line bg-raised px-3 py-1.5 text-[13px] font-medium hover:border-faint">
                <Pencil className="size-4" aria-hidden /> Edit diff
              </button>
            )}
            <button
              type="button"
              onClick={() => run({ compare: true })}
              disabled={busy || !diff.trim()}
              className="inline-flex items-center gap-1.5 rounded border border-line bg-raised px-3 py-1.5 text-[13px] font-medium hover:border-faint disabled:opacity-50"
            >
              <GitCompare className="size-4" aria-hidden /> Compare off vs on
            </button>
            <button
              type="button"
              onClick={() => run()}
              disabled={busy || !diff.trim()}
              className="inline-flex items-center gap-1.5 rounded bg-mem-deep px-3.5 py-1.5 text-[13px] font-semibold text-white hover:bg-mem-deep/85 disabled:opacity-50"
            >
              {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Play className="size-4" aria-hidden />}
              {busy ? (memoryOn ? 'Reviewing with memory' : 'Reviewing') : reviewing ? 'Run review again' : 'Run review'}
            </button>
          </div>
        </header>

        <div ref={scroller} className="flex-1 overflow-y-auto px-5 py-4">
          {error && (
            <p role="alert" className="mb-4 flex gap-2 rounded-md border border-del/50 bg-del/10 px-3 py-2 text-[13px] text-del">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden /> {error}
            </p>
          )}

          {cmp ? (
            <CompareView off={cmp.off} on={cmp.on} />
          ) : data ? (
            <>
              <Summary r={data.result} />
              <DiffView key={runId} data={data} bankId={bankId} onSaved={saved} />
            </>
          ) : diff ? (
            <label className="block">
              <span className="mb-2 block text-[13px] text-muted">Diff to review. Edit it, or paste your own.</span>
              <textarea value={diff} onChange={(e) => { setDiff(e.target.value); setLabel('Custom diff'); }} spellCheck={false} className="h-[60dvh] w-full rounded-md border border-line bg-panel p-3 font-mono text-[13px] leading-6" />
            </label>
          ) : (
            <div className="mx-auto mt-12 max-w-xl space-y-4">
              <h3 className="text-lg font-semibold">Paste a pull request diff</h3>
              <p className="text-muted">Paste the output of <code className="rounded bg-raised px-1 font-mono">git diff</code>, or start with the sample PR from a payments service.</p>
              <textarea value={diff} onChange={(e) => { setDiff(e.target.value); setLabel('Custom diff'); }} spellCheck={false} placeholder="diff --git a/src/app.ts b/src/app.ts" className="h-40 w-full rounded-md border border-line bg-panel p-3 font-mono text-[13px] placeholder:text-faint" />
              <button type="button" onClick={() => loadSample()} className="inline-flex items-center gap-2 rounded border border-line bg-raised px-3 py-2 text-[13px] font-medium hover:border-faint">
                <FilePlus2 className="size-4 text-mem" aria-hidden /> Load sample PR
              </button>
            </div>
          )}
        </div>
      </main>

      <MemoryPanel bankId={bankId} trace={trace} events={events} modelVersion={modelVersion} />
    </div>
  );
}

function Seg({ on, onClick, icon: Icon, label }: { on: boolean; onClick: () => void; icon: typeof Eye; label: string }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 ${on ? 'bg-raised text-ink shadow-[inset_0_0_0_1px_var(--color-line)]' : 'text-muted hover:text-ink'}`}>
      <Icon className={`size-4 ${on && label.endsWith('on') ? 'text-mem' : ''}`} aria-hidden /> {label}
    </button>
  );
}

function Summary({ r }: { r: ReviewResult }) {
  const n = r.findings.length;
  return (
    <div className="mb-4 space-y-2 text-[13px]">
      <p className="text-muted">
        <span className="font-semibold text-ink">{n} comment{n === 1 ? '' : 's'}</span>
        {r.memoryOn && !r.memoryError && <> · <span className="text-mem">{r.suppressed.length} hidden by memory</span></>}
        {!r.memoryOn && <> · memory off</>}
        {' '}· {r.llm.model}, {(r.llm.ms / 1000).toFixed(1)} s
      </p>
      {n === 0 && <p>No comments. Nothing in this diff broke a team rule or looked risky.</p>}
      {r.memoryError && <p className="text-warn">Memory was skipped because Hindsight failed: {r.memoryError}</p>}
      {r.skippedFiles.length > 0 && <p className="text-warn">Not reviewed because the diff is large: {r.skippedFiles.join(', ')}</p>}
      {r.droppedFindings > 0 && <p className="text-faint">{r.droppedFindings} comment{r.droppedFindings === 1 ? '' : 's'} pointed at lines outside the diff and {r.droppedFindings === 1 ? 'was' : 'were'} dropped.</p>}
    </div>
  );
}
