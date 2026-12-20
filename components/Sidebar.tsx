'use client';
import { FolderGit2, History, Plus } from 'lucide-react';
import { useState } from 'react';
import type { AppEvent } from '../lib/events.ts';
import { DemoPanel, type DemoAction } from './DemoPanel.tsx';

export function Sidebar(props: {
  banks: string[];
  bankId: string;
  events: AppEvent[];
  mode: 'real' | 'mock' | null;
  busy: boolean;
  demoActive: DemoAction | null;
  onSelect: (id: string) => void;
  onAdd: (id: string) => void;
  onDemo: (a: DemoAction) => void;
}) {
  const [name, setName] = useState('');
  const { events } = props;
  const reviews = events.filter((e) => e.type === 'review');
  const stats = [
    ['Reviews run', reviews.length],
    ['Decisions remembered', events.filter((e) => e.type === 'feedback').length],
    ['Comments hidden by memory', reviews.reduce((n, e) => n + (e.type === 'review' ? e.suppressed : 0), 0)],
    ['Regressions flagged', reviews.reduce((n, e) => n + (e.type === 'review' ? e.regressions : 0), 0)],
  ] as const;

  function add(e: React.FormEvent) {
    e.preventDefault();
    const slug = name.toLowerCase().replace(/^repo-/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 56);
    if (slug.length < 2) return;
    props.onAdd(`repo-${slug}`);
    setName('');
  }

  return (
    <aside className="flex flex-col gap-6 border-b border-line bg-panel px-4 py-5 lg:overflow-y-auto lg:border-r lg:border-b-0">
      <div className="flex items-center gap-2.5">
        <span className="grid size-8 place-items-center rounded-md bg-mem-deep text-white"><History className="size-4.5" aria-hidden /></span>
        <div className="leading-tight">
          <h1 className="text-[15px] font-semibold">Hindsight PR</h1>
          <p className="text-xs text-muted">Reviews that remember</p>
        </div>
      </div>

      <nav aria-label="Repositories" className="space-y-2">
        <h2 className="text-xs font-semibold text-muted">Repositories</h2>
        <ul className="space-y-0.5">
          {props.banks.map((b) => (
            <li key={b}>
              <button
                type="button"
                onClick={() => props.onSelect(b)}
                aria-current={b === props.bankId ? 'true' : undefined}
                className={`flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[13px] ${b === props.bankId ? 'bg-raised font-medium text-ink shadow-[inset_2px_0_0_var(--color-mem)]' : 'text-muted hover:bg-raised/60 hover:text-ink'}`}
              >
                <FolderGit2 className="size-4 shrink-0" aria-hidden />
                <span className="truncate">{b}</span>
              </button>
            </li>
          ))}
        </ul>
        <form onSubmit={add} className="flex gap-1.5">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="New repository name"
            aria-label="New repository name"
            className="min-w-0 flex-1 rounded border border-line bg-canvas px-2.5 py-1.5 text-[13px] placeholder:text-faint"
          />
          <button type="submit" aria-label="Add repository" className="grid size-8 place-items-center rounded border border-line bg-raised hover:border-faint">
            <Plus className="size-4" aria-hidden />
          </button>
        </form>
        <p className="text-xs text-faint">Each repository gets its own memory bank, so lessons never leak between projects.</p>
      </nav>

      <DemoPanel seeded={events.some((e) => e.type === 'seed')} busy={props.busy} active={props.demoActive} onAction={props.onDemo} />

      <section className="space-y-2">
        <h2 className="text-xs font-semibold text-muted">This repository so far</h2>
        <dl className="space-y-1.5 text-[13px]">
          {stats.map(([label, n]) => (
            <div key={label} className="flex items-baseline justify-between gap-3">
              <dt className="text-muted">{label}</dt>
              <dd className="font-semibold tabular-nums">{n}</dd>
            </div>
          ))}
        </dl>
      </section>

      <p className="mt-auto text-xs text-faint">
        {props.mode === 'mock' ? 'Memory: offline mock. Nothing is saved to Hindsight.' : props.mode === 'real' ? 'Memory: Vectorize Hindsight' : ''}
      </p>
    </aside>
  );
}
