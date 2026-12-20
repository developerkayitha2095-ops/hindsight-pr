import { EyeOff } from 'lucide-react';
import type { Finding, Suppressed } from '../lib/review.ts';
import { FindingCard } from './FindingCard.tsx';
import type { Decision, ReviewResponse } from './types.ts';

const key = (file: string, line: number) => `${file}\u0000${line}`;

function group<T extends { file: string; line: number }>(items: T[]) {
  const m = new Map<string, T[]>();
  for (const i of items) m.set(key(i.file, i.line), [...(m.get(key(i.file, i.line)) ?? []), i]);
  return m;
}

export function DiffView({ data, bankId, onSaved }: { data: ReviewResponse; bankId: string; onSaved: (d: Decision, f: Finding, reason: string | null) => void }) {
  const { files, result } = data;
  const findings = group(result.findings);
  const hidden = group<Suppressed>(result.suppressed);

  return (
    <div className="space-y-5 pb-10">
      {files.map((file) => (
        <section key={file.path} className="overflow-hidden rounded-md border border-line">
          <h2 className="flex items-center justify-between border-b border-line bg-panel px-4 py-2 font-mono text-[13px]">
            {file.path}
            <span className="text-xs text-add">+{file.lines.filter((l) => l.kind === 'add').length}</span>
          </h2>
          <div className="font-mono text-[13px] leading-6">
            {file.lines.map((l, i) => {
              const k = l.kind === 'add' && l.n !== null ? key(file.path, l.n) : null;
              return (
                <div key={i}>
                  <div className={`grid grid-cols-[3.25rem_1.5rem_minmax(0,1fr)] ${l.kind === 'add' ? 'bg-add/10' : l.kind === 'del' ? 'bg-del/10' : ''}`}>
                    <span className="select-none pr-2 text-right text-faint">{l.n ?? ''}</span>
                    <span className={`select-none text-center ${l.kind === 'add' ? 'text-add' : l.kind === 'del' ? 'text-del' : 'text-faint'}`}>
                      {l.kind === 'add' ? '+' : l.kind === 'del' ? '-' : ''}
                    </span>
                    <code className="pr-3 break-words whitespace-pre-wrap">{l.text || ' '}</code>
                  </div>
                  {k && hidden.get(k)?.map((s, j) => (
                    <p key={j} className="settle my-1.5 mr-3 ml-3 flex sm:ml-[4.75rem] items-start gap-2 rounded border border-mem/30 bg-mem/5 px-3 py-1.5 font-sans text-xs text-mem">
                      <EyeOff className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                      <span>
                        <strong className="font-semibold">Hidden by memory:</strong> {s.title}
                        <span className="line-clamp-1 text-muted">Your team rejected something similar. {s.by.text}</span>
                      </span>
                    </p>
                  ))}
                  {k && findings.get(k)?.map((f, j) => <FindingCard key={j} f={f} bankId={bankId} onSaved={onSaved} />)}
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
