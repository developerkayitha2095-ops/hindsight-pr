import { EyeOff } from 'lucide-react';
import type { Finding, ReviewResult } from '../lib/review.ts';

const SEV = { blocker: ['Blocker', 'text-del'], major: ['Major', 'text-warn'], minor: ['Minor', 'text-info'], nit: ['Nit', 'text-muted'] } as const;

const count = (r: ReviewResult) => ({
  shown: r.findings.length,
  serious: r.findings.filter((f) => f.severity === 'blocker' || f.severity === 'major').length,
  nits: r.findings.filter((f) => f.severity === 'nit').length,
  hidden: r.suppressed.length,
  bugs: r.findings.filter((f) => f.regressionCommit).length,
  rules: r.findings.filter((f) => f.memory.some((m) => m.kind === 'enforced')).length,
});

const ROWS: [string, keyof ReturnType<typeof count>][] = [
  ['Comments shown', 'shown'],
  ['Blockers and majors', 'serious'],
  ['Nits', 'nits'],
  ['Hidden by memory', 'hidden'],
  ['Past bugs cited', 'bugs'],
  ['Team rules applied', 'rules'],
];

export function CompareView({ off, on }: { off: ReviewResult; on: ReviewResult }) {
  const a = count(off);
  const b = count(on);
  return (
    <div className="space-y-5 pb-10">
      <p className="text-[13px] text-muted">The same diff reviewed twice. Left: the model sees only the code. Right: it also gets what this repository has taught Hindsight.</p>
      {on.memoryError && <p className="text-[13px] text-warn">Memory was skipped on the right because Hindsight failed: {on.memoryError}</p>}

      <table className="w-full max-w-xl text-[13px]">
        <thead>
          <tr className="border-b border-line text-left text-muted">
            <th className="py-1.5 font-medium"><span className="sr-only">Measure</span></th>
            <th className="py-1.5 text-right font-medium">Without memory</th>
            <th className="py-1.5 text-right font-medium text-mem">With memory</th>
          </tr>
        </thead>
        <tbody>
          {ROWS.map(([label, k]) => (
            <tr key={k} className="border-b border-line/60">
              <td className="py-1.5">{label}</td>
              <td className="py-1.5 text-right tabular-nums">{a[k]}</td>
              <td className={`py-1.5 text-right font-semibold tabular-nums ${b[k] !== a[k] ? 'text-mem' : ''}`}>{b[k]}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="grid gap-4 xl:grid-cols-2">
        <Column title="Without memory" r={off} />
        <Column title="With memory" r={on} accent />
      </div>
    </div>
  );
}

function Column({ title, r, accent }: { title: string; r: ReviewResult; accent?: boolean }) {
  return (
    <section className={`rounded-md border ${accent ? 'border-mem/50' : 'border-line'}`}>
      <h3 className={`border-b px-4 py-2 font-semibold ${accent ? 'border-mem/30 text-mem' : 'border-line'}`}>{title}</h3>
      <ul className="divide-y divide-line/60">
        {r.findings.length === 0 && <li className="px-4 py-3 text-[13px] text-muted">No comments.</li>}
        {r.findings.map((f, i) => <Item key={i} f={f} />)}
        {r.suppressed.map((s, i) => (
          <li key={`h${i}`} className="flex items-start gap-2 bg-mem/5 px-4 py-2.5 text-[13px] text-mem">
            <EyeOff className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span><strong className="font-semibold">Hidden by memory:</strong> {s.title}<span className="block text-xs text-muted">{s.file}:{s.line}</span></span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Item({ f }: { f: Finding }) {
  const [label, tone] = SEV[f.severity];
  return (
    <li className={`px-4 py-2.5 text-[13px] ${f.memory.length ? 'shadow-[inset_3px_0_0_var(--color-mem)]' : ''}`}>
      <p><span className={`font-semibold ${tone}`}>{label}</span> <span className="font-medium">{f.title}</span></p>
      <p className="text-xs text-faint">{f.file}:{f.line}</p>
      {f.regressionCommit && <p className="mt-1 text-xs text-mem">Same shape as the bug fixed in <code className="font-mono">{f.regressionCommit}</code></p>}
      {!f.regressionCommit && f.memory.length > 0 && <p className="mt-1 text-xs text-mem">Raised because of a team rule</p>}
    </li>
  );
}
