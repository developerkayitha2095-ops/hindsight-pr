import type { ReactNode } from 'react';

function inline(s: string): ReactNode[] {
  return s.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((p, i) =>
    p.startsWith('**') && p.endsWith('**') && p.length > 4 ? (
      <strong key={i} className="font-semibold text-ink">{p.slice(2, -2)}</strong>
    ) : p.startsWith('`') && p.endsWith('`') && p.length > 2 ? (
      <code key={i} className="rounded bg-raised px-1 font-mono text-[0.92em]">{p.slice(1, -1)}</code>
    ) : (
      p
    ),
  );
}

/** Just enough markdown for the constitution Hindsight writes: headings, lists, bold, code. */
export function Md({ text }: { text: string }) {
  const out: ReactNode[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  const flush = () => {
    if (!list) return;
    const Tag = list.ordered ? 'ol' : 'ul';
    out.push(
      <Tag key={out.length} className={`my-2 space-y-1.5 pl-5 ${list.ordered ? 'list-decimal' : 'list-disc'} marker:text-faint`}>
        {list.items.map((t, i) => <li key={i}>{inline(t)}</li>)}
      </Tag>,
    );
    list = null;
  };
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    const item = line.match(/^(\d+[.)]|[-*])\s+(.*)/);
    if (item) {
      const ordered = /^\d/.test(item[1]!);
      if (list && list.ordered !== ordered) flush();
      (list ??= { ordered, items: [] }).items.push(item[2]!);
      continue;
    }
    flush();
    const heading = line.match(/^#{1,4}\s+(.*)/);
    if (heading) out.push(<h4 key={out.length} className="mt-3 mb-1 font-semibold text-ink">{inline(heading[1]!)}</h4>);
    else if (line) out.push(<p key={out.length} className="my-2">{inline(line)}</p>);
  }
  flush();
  return <div className="text-[13px] leading-relaxed text-ink/90">{out}</div>;
}
