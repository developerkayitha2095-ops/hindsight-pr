'use client';
import { BookOpenCheck, Brain, Database, Eye, EyeOff, History, Loader2, RefreshCw, ShieldCheck, TriangleAlert } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { AppEvent } from '../lib/events.ts';
import type { Constitution, Rule } from '../lib/memory.ts';
import { getJson, postJson } from './client.ts';
import { Md } from './Md.tsx';
import type { TraceEntry } from './types.ts';

type Tab = 'trace' | 'timeline' | 'model' | 'curve';
const TABS: { id: Tab; label: string }[] = [
  { id: 'trace', label: 'Live trace' },
  { id: 'timeline', label: 'Timeline' },
  { id: 'model', label: 'Mental model' },
  { id: 'curve', label: 'Learning curve' },
];

export function MemoryPanel(props: { bankId: string; trace: TraceEntry[]; events: AppEvent[]; modelVersion: number }) {
  const [tab, setTab] = useState<Tab>('trace');
  return (
    <aside className="flex min-h-0 flex-col border-t border-line bg-panel lg:border-t-0 lg:border-l">
      <div role="tablist" aria-label="Memory" className="flex shrink-0 gap-0.5 overflow-x-auto border-b border-line px-2 pt-2">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            id={`tab-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls="memory-body"
            onClick={() => setTab(t.id)}
            className={`shrink-0 rounded-t px-2 py-2 text-[13px] font-medium ${tab === t.id ? 'border-b-2 border-mem text-ink' : 'text-muted hover:text-ink'}`}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div id="memory-body" role="tabpanel" aria-labelledby={`tab-${tab}`} className="min-h-0 flex-1 overflow-y-auto p-4">
        {tab === 'trace' && <Trace trace={props.trace} />}
        {tab === 'timeline' && <Timeline events={props.events} />}
        {tab === 'model' && <Model bankId={props.bankId} version={props.modelVersion} />}
        {tab === 'curve' && <Curve events={props.events} />}
      </div>
    </aside>
  );
}

const TRACE_ICON = { recall: Brain, hide: EyeOff, flag: History, retain: BookOpenCheck, warn: TriangleAlert } as const;

function Trace({ trace }: { trace: TraceEntry[] }) {
  if (!trace.length) return <Empty title="Nothing recalled yet" text="Run a review. Every memory Hindsight hands to the reviewer shows up here, with what it changed." />;
  return (
    <ol className="space-y-3">
      {[...trace].reverse().map((t) => {
        const Icon = TRACE_ICON[t.kind];
        return (
          <li key={t.id} className="settle flex gap-3">
            <Icon className={`mt-0.5 size-4 shrink-0 ${t.kind === 'warn' ? 'text-warn' : 'text-mem'}`} aria-hidden />
            <div className="min-w-0 text-[13px]">
              <p className="font-medium">{t.text}</p>
              {t.detail && <p className="mt-0.5 line-clamp-3 text-xs text-muted">{t.detail}</p>}
              <p className="mt-0.5 text-xs text-faint">{new Date(t.at).toLocaleTimeString()}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function describe(e: AppEvent): { icon: typeof Eye; text: string; detail?: string } {
  if (e.type === 'review') {
    const bits = [`${e.findings} comment${e.findings === 1 ? '' : 's'}`];
    if (e.memory) bits.push(`${e.suppressed} hidden by memory`, `${e.regressions} regression${e.regressions === 1 ? '' : 's'}`);
    return { icon: e.memory ? Eye : EyeOff, text: `${e.label ? e.label + ': ' : ''}${e.memory ? 'reviewed with memory' : 'reviewed without memory'}${e.compare ? ' (compare)' : ''}`, detail: bits.join(', ') };
  }
  if (e.type === 'seed') return { icon: Database, text: `Ingested ${e.commits} past bug fixes`, detail: 'Retained in Hindsight as bug history' };
  const verb = { accept: 'Accepted', reject: 'Rejected as noise', enforce: 'Always enforced' }[e.decision];
  return { icon: e.decision === 'enforce' ? ShieldCheck : BookOpenCheck, text: `${verb}: ${e.title}`, detail: e.reason ?? undefined };
}

function Timeline({ events }: { events: AppEvent[] }) {
  if (!events.length) return <Empty title="No history yet" text="Reviews and your Accept, Reject and Always enforce decisions are listed here, newest first." />;
  return (
    <ol className="space-y-3">
      {[...events].reverse().map((e, i) => {
        const d = describe(e);
        return (
          <li key={i} className="flex gap-3">
            <d.icon className="mt-0.5 size-4 shrink-0 text-faint" aria-hidden />
            <div className="min-w-0 text-[13px]">
              <p className="font-medium">{d.text}</p>
              {d.detail && <p className="mt-0.5 text-xs text-muted">{d.detail}</p>}
              <p className="mt-0.5 text-xs text-faint">{new Date(e.at).toLocaleString()}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

type Snapshot = { constitution: Constitution; rules: Rule[]; mode: 'real' | 'mock' };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function Model({ bankId, version }: { bankId: string; version: number }) {
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [waiting, setWaiting] = useState(false);
  const run = useRef(0); // a newer load cancels an older polling loop

  const load = useCallback(
    async (refresh: boolean) => {
      const id = ++run.current;
      setError(null);
      setWaiting(true);
      try {
        const first = await (refresh ? postJson<Snapshot>('/api/constitution', { bankId }) : getJson<Snapshot>(`/api/constitution?bankId=${bankId}`));
        if (id !== run.current) return;
        setSnap(first);
        // Hindsight writes the constitution in the background: poll until it changes or fills in.
        const start = `${first.constitution.content}|${first.constitution.updatedAt}`;
        for (let i = 0; i < 8 && (refresh || first.constitution.content === null); i++) {
          await sleep(3000);
          if (id !== run.current) return;
          const next = await getJson<Snapshot>(`/api/constitution?bankId=${bankId}`);
          if (id !== run.current) return;
          setSnap(next);
          if (`${next.constitution.content}|${next.constitution.updatedAt}` !== start) break;
        }
      } catch (e) {
        if (id === run.current) setError((e as Error).message);
      } finally {
        if (id === run.current) setWaiting(false);
      }
    },
    [bankId],
  );

  // Reload when the repository changes and after every saved decision.
  useEffect(() => {
    void load(false);
    return () => {
      run.current++;
    };
  }, [load, version]);

  const content = snap?.constitution.content;
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-semibold">Team coding constitution</h2>
        <button
          type="button"
          onClick={() => void load(true)}
          disabled={waiting}
          className="inline-flex shrink-0 items-center gap-1.5 rounded border border-line bg-raised px-2.5 py-1.5 text-[13px] font-medium whitespace-nowrap hover:border-faint disabled:opacity-60"
        >
          {waiting ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <RefreshCw className="size-4" aria-hidden />}
          Rebuild from memory
        </button>
      </div>

      {error && <p role="alert" className="text-[13px] text-del">Could not load the constitution: {error}</p>}

      {content ? (
        <Md text={content} />
      ) : (
        !error && (
          <Empty
            title={waiting ? 'Hindsight is writing it' : 'Nothing learned yet'}
            text={waiting ? 'It usually takes a few seconds. This page checks again on its own.' : 'Accept, reject or enforce a few comments and Hindsight will turn them into team rules.'}
          />
        )
      )}

      {!!snap?.rules.length && (
        <section>
          <h3 className="mb-2 text-xs font-semibold text-muted">Always enforced ({snap.rules.length})</h3>
          <ul className="space-y-2">
            {snap.rules.map((r) => (
              <li key={r.id} className="flex gap-2 text-[13px]">
                <ShieldCheck className="mt-0.5 size-4 shrink-0 text-mem" aria-hidden />
                <span><span className="font-medium">{r.name}</span><span className="block text-xs text-muted">{r.content}</span></span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function Empty({ title, text }: { title: string; text: string }) {
  return (
    <div className="rounded-md border border-dashed border-line p-4 text-[13px]">
      <p className="font-medium">{title}</p>
      <p className="mt-1 text-muted">{text}</p>
    </div>
  );
}

/** Per memory-on review: what you saw, and what memory kept off your screen. Under each bar: how many decisions Hindsight had been taught by then. */
function Curve({ events }: { events: AppEvent[] }) {
  let taught = 0;
  const all: { label: string; taught: number; shown: number; hidden: number; bugs: number }[] = [];
  for (const e of events) {
    if (e.type === 'feedback') taught++;
    else if (e.type === 'review' && e.memory && !e.compare) all.push({ label: e.label ?? 'Review', taught, shown: e.findings, hidden: e.suppressed, bugs: e.regressions });
  }
  const pts = all.slice(-8);
  if (!pts.length) return <Empty title="No curve yet" text="Run reviews with memory on. Each one adds a bar: comments you saw, and comments memory kept off your screen." />;

  const W = 360, H = 150, base = 120;
  const slot = W / Math.max(pts.length, 4);
  const bw = Math.min(30, slot * 0.6);
  const max = Math.max(1, ...pts.map((p) => p.shown + p.hidden));
  const y = (n: number) => (n / max) * (base - 14);
  return (
    <div className="space-y-4">
      <h2 className="font-semibold">Comments per review</h2>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={pts.map((p) => `${p.label}: ${p.shown} shown, ${p.hidden} hidden`).join('. ')} className="w-full">
        <line x1="0" x2={W} y1={base} y2={base} stroke="var(--color-line)" />
        {pts.map((p, i) => {
          const x = i * slot + (slot - bw) / 2;
          return (
            <g key={i} fontSize="11" textAnchor="middle" fill="var(--color-muted)">
              <rect x={x} y={base - y(p.shown)} width={bw} height={y(p.shown)} fill="var(--color-faint)" rx="2" />
              <rect x={x} y={base - y(p.shown + p.hidden)} width={bw} height={y(p.hidden)} fill="var(--color-mem)" rx="2" />
              <text x={x + bw / 2} y={base - y(p.shown + p.hidden) - 4} fill="var(--color-ink)">{p.shown}</text>
              <text x={x + bw / 2} y={base + 14}>{p.label.slice(0, 9)}</text>
              <text x={x + bw / 2} y={base + 27} fill="var(--color-faint)">{p.taught} taught</text>
            </g>
          );
        })}
      </svg>
      <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        <span><span className="mr-1 inline-block size-2.5 rounded-sm bg-faint align-middle" />Shown to you</span>
        <span><span className="mr-1 inline-block size-2.5 rounded-sm bg-mem align-middle" />Hidden by memory</span>
      </p>
      <ul className="space-y-1.5 text-[13px]">
        {pts.map((p, i) => (
          <li key={i}>
            <span className="font-medium">{p.label}</span> after {p.taught} decision{p.taught === 1 ? '' : 's'}: {p.shown} shown, <span className="text-mem">{p.hidden} hidden</span>
            {p.bugs > 0 && <>, {p.bugs} past bug{p.bugs === 1 ? '' : 's'} cited</>}
          </li>
        ))}
      </ul>
    </div>
  );
}
