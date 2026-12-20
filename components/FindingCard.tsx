'use client';
import { Check, History, Loader2, ShieldCheck, X } from 'lucide-react';
import { useState } from 'react';
import type { Finding } from '../lib/review.ts';
import { postJson } from './client.ts';
import type { Decision } from './types.ts';

const SEVERITY = {
  blocker: { label: 'Blocker', dot: 'bg-del', text: 'text-del' },
  major: { label: 'Major', dot: 'bg-warn', text: 'text-warn' },
  minor: { label: 'Minor', dot: 'bg-info', text: 'text-info' },
  nit: { label: 'Nit', dot: 'bg-faint', text: 'text-muted' },
} as const;

const DONE: Record<Decision, string> = {
  accept: 'Accepted. Hindsight now knows this kind of comment is useful.',
  reject: 'Rejected as noise. Memory will hide this kind of comment next time.',
  enforce: 'Always enforced. Memory will raise this on every future review.',
};

type State = { kind: 'idle' } | { kind: 'saving'; d: Decision } | { kind: 'done'; d: Decision } | { kind: 'error'; message: string };

export function FindingCard({ f, bankId, onSaved }: { f: Finding; bankId: string; onSaved: (d: Decision, f: Finding, reason: string | null) => void }) {
  const [reason, setReason] = useState('');
  const [state, setState] = useState<State>({ kind: 'idle' });
  const sev = SEVERITY[f.severity];
  const remembered = f.memory.length > 0;

  async function save(d: Decision) {
    const why = reason.trim() || null;
    setState({ kind: 'saving', d });
    try {
      await postJson('/api/feedback', {
        bankId, decision: d, file: f.file, line: f.line, title: f.title, body: f.body,
        category: f.category, suggestedFix: f.suggestedFix, reason: why,
      });
      setState({ kind: 'done', d });
      onSaved(d, f, why);
    } catch (e) {
      setState({ kind: 'error', message: (e as Error).message });
    }
  }

  const busy = state.kind === 'saving';
  return (
    <article className={`settle my-2 mr-3 ml-3 rounded-md border bg-panel font-sans sm:ml-[4.75rem] ${remembered ? 'border-mem/50 shadow-[inset_3px_0_0_var(--color-mem)]' : 'border-line'}`}>
      <div className="space-y-2 px-4 py-3">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${sev.text}`}>
            <span className={`size-2 rounded-full ${sev.dot}`} aria-hidden /> {sev.label}
          </span>
          <h3 className="font-semibold">{f.title}</h3>
          <span className="text-xs text-faint">{f.category}</span>
        </div>

        {f.regressionCommit && (
          <p className="flex items-start gap-2 rounded bg-mem/10 px-2.5 py-1.5 text-[13px] text-mem">
            <History className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>
              Same shape as the bug fixed in <code className="rounded bg-mem/15 px-1 font-mono">{f.regressionCommit}</code>. Memory brought it back.
            </span>
          </p>
        )}

        <p className="max-w-[72ch] text-[13px] text-ink/90">{f.body}</p>

        {f.suggestedFix && (
          <div className="max-w-[72ch] rounded bg-canvas px-3 py-2 text-[13px]">
            <span className="font-semibold text-add">Suggested fix. </span>
            <span className="text-ink/90">{f.suggestedFix}</span>
          </div>
        )}

        {remembered && (
          <ul className="space-y-1 border-t border-line/70 pt-2 text-xs text-muted">
            {f.memory.map((m) => (
              <li key={m.id} className="flex gap-2">
                <span className="shrink-0 font-semibold text-mem">{m.kind === 'bug' ? 'Past bug' : 'Team rule'}</span>
                <span className="line-clamp-2">{m.text}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="border-t border-line px-4 py-2.5">
        {state.kind === 'done' ? (
          <p role="status" className="flex items-center gap-2 text-[13px] text-add">
            <Check className="size-4" aria-hidden /> {DONE[state.d]}
          </p>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              disabled={busy}
              maxLength={500}
              placeholder="Why? (optional)"
              aria-label={`Reason for your decision on: ${f.title}`}
              className="min-w-40 flex-1 rounded border border-line bg-canvas px-2.5 py-1.5 text-[13px] placeholder:text-faint"
            />
            <Action onClick={() => save('accept')} busy={busy && state.d === 'accept'} disabled={busy} icon={Check} label="Accept" tone="text-add" />
            <Action onClick={() => save('reject')} busy={busy && state.d === 'reject'} disabled={busy} icon={X} label="Reject (noise)" tone="text-del" />
            <Action onClick={() => save('enforce')} busy={busy && state.d === 'enforce'} disabled={busy} icon={ShieldCheck} label="Always enforce" tone="text-mem" />
          </div>
        )}
        {state.kind === 'error' && (
          <p role="alert" className="mt-2 text-[13px] text-del">Could not save: {state.message}</p>
        )}
      </div>
    </article>
  );
}

function Action({ onClick, busy, disabled, icon: Icon, label, tone }: { onClick: () => void; busy: boolean; disabled: boolean; icon: typeof Check; label: string; tone: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex items-center gap-1.5 rounded border border-line bg-raised px-2.5 py-1.5 text-[13px] font-medium hover:border-faint disabled:opacity-50 ${tone}`}
    >
      {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Icon className="size-4" aria-hidden />}
      <span className="text-ink">{label}</span>
    </button>
  );
}
