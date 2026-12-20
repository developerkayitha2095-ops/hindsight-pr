'use client';
import { Check, Database, FolderGit2, Loader2, Play, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { BUG_FIXES, DEMO_PRS } from '../lib/demo-data.ts';

export type DemoAction = 'load' | 'seed' | 'reset' | `pr${1 | 2 | 3}`;

const btn = 'flex w-full items-center gap-2 rounded border border-line bg-raised px-3 py-2 text-left text-[13px] font-medium hover:border-faint disabled:opacity-50';

export function DemoPanel(props: { seeded: boolean; busy: boolean; active: DemoAction | null; onAction: (a: DemoAction) => void }) {
  const [confirm, setConfirm] = useState(false);
  const spin = (a: DemoAction) => props.active === a;
  const Icon = ({ a, Ico }: { a: DemoAction; Ico: typeof Play }) =>
    spin(a) ? <Loader2 className="size-4 shrink-0 animate-spin" aria-hidden /> : <Ico className="size-4 shrink-0 text-mem" aria-hidden />;

  return (
    <section className="space-y-2" aria-label="Demo simulator">
      <h2 className="text-xs font-semibold text-muted">Demo: ledgerly-api, a made-up payments API</h2>
      <button type="button" className={btn} disabled={props.busy} onClick={() => props.onAction('load')}>
        <Icon a="load" Ico={FolderGit2} /> Load repo
      </button>
      <button type="button" className={btn} disabled={props.busy} onClick={() => props.onAction('seed')}>
        <Icon a="seed" Ico={Database} /> Ingest bug history
        {props.seeded && <span className="ml-auto inline-flex shrink-0 items-center gap-1 text-xs whitespace-nowrap text-add"><Check className="size-3.5" aria-hidden /> {BUG_FIXES.length} fixes</span>}
      </button>
      {DEMO_PRS.map((p) => (
        <button key={p.n} type="button" className={btn} disabled={props.busy} title={p.hint} onClick={() => props.onAction(`pr${p.n}`)}>
          <Icon a={`pr${p.n}`} Ico={Play} /> <span>PR #{p.n}: {p.title}</span>
        </button>
      ))}
      <button
        type="button"
        disabled={props.busy}
        onBlur={() => setConfirm(false)}
        onClick={() => (confirm ? (setConfirm(false), props.onAction('reset')) : setConfirm(true))}
        className={`${btn} ${confirm ? 'border-del text-del' : ''}`}
      >
        {spin('reset') ? <Loader2 className="size-4 shrink-0 animate-spin" aria-hidden /> : <RotateCcw className="size-4 shrink-0 text-del" aria-hidden />}
        {confirm ? 'Click again to erase this repo’s memory' : 'Reset memory'}
      </button>
    </section>
  );
}
