import parse from 'parse-diff';

export type DiffLine = { kind: 'add' | 'del' | 'ctx'; n: number | null; text: string };
export type DiffFile = { path: string; lines: DiffLine[] };

// Lockfiles and minified output burn the model's token budget and never need review.
const SKIP = /(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml)$|\.min\.(js|css)$|\.map$/;

/** Files with at least one added line. `n` is the line number in the NEW file (null for deleted lines). */
export function parseDiff(text: string): DiffFile[] {
  const files: DiffFile[] = [];
  for (const f of parse(text)) {
    const path = f.to && f.to !== '/dev/null' ? f.to : f.from;
    if (!path || f.deleted || SKIP.test(path)) continue;
    const lines = f.chunks.flatMap((c) =>
      c.changes.map((ch): DiffLine => {
        const body = ch.content.slice(1); // parse-diff keeps the leading + / - / space
        if (ch.type === 'add') return { kind: 'add', n: ch.ln, text: body };
        if (ch.type === 'del') return { kind: 'del', n: null, text: body };
        return { kind: 'ctx', n: ch.ln2, text: body };
      }),
    );
    if (lines.some((l) => l.kind === 'add')) files.push({ path, lines });
  }
  return files;
}

/** Diff as the model sees it: real new-file line numbers, so it can cite them without counting. */
export function renderForLlm(files: DiffFile[], maxChars: number) {
  let text = '';
  const included: string[] = [];
  const skipped: string[] = [];
  for (const f of files) {
    const body = f.lines
      .map((l) => (l.kind === 'add' ? `L${l.n}: + ${l.text}` : l.kind === 'ctx' ? `L${l.n}:   ${l.text}` : `      - ${l.text}`))
      .join('\n');
    const block = `### ${f.path}\n${body}\n\n`;
    if (text.length + block.length <= maxChars) {
      text += block;
      included.push(f.path);
    } else if (!included.length) {
      text = block.slice(0, maxChars) + '\n[diff truncated]\n'; // one huge file: review the top of it
      included.push(f.path);
    } else {
      skipped.push(f.path);
    }
  }
  return { text, included, skipped };
}

/** The model sometimes drops directories from a path; accept a unique-suffix match. */
export function findFile(files: DiffFile[], path: string): DiffFile | undefined {
  return (
    files.find((f) => f.path === path) ??
    files.find((f) => f.path.endsWith('/' + path) || path.endsWith('/' + f.path))
  );
}

/** Closest added line to `line`, so a comment always lands on code the PR actually changed. */
export function nearestAdded(file: DiffFile, line: number): number | null {
  let best: number | null = null;
  for (const l of file.lines) {
    if (l.kind !== 'add' || l.n === null) continue;
    if (best === null || Math.abs(l.n - line) < Math.abs(best - line)) best = l.n;
  }
  return best;
}
