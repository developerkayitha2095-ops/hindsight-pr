import { findFile, nearestAdded, parseDiff, renderForLlm, type DiffFile } from './diff.ts';
import { askJson, type LlmUse } from './llm.ts';
import type { Hit, MemoryStore } from './memory.ts';
import { LlmFindings, llmFindingsJsonSchema, type RawFinding } from './schema.ts';

// Sized for Groq's ~8K tokens/minute: ~2.5K diff + ~1K memory + prompt + up to 3K answer.
const MAX_DIFF_CHARS = 8000;
const MAX_MEMORY_TEXT = 280;
const TAKE = { rejected: 4, enforced: 5, bug: 3 } as const;
const LETTER = { rejected: 'R', enforced: 'E', bug: 'B' } as const;

export type MemoryKind = 'rejected' | 'enforced' | 'bug';
export type MemoryRef = { id: string; kind: MemoryKind; text: string };
export type Finding = Omit<RawFinding, 'memoryIds' | 'suppressedBy'> & {
  /** Enforced rules and past bugs that made this comment appear. */
  memory: MemoryRef[];
  /** Commit of the past bug this resembles, when memory named one. */
  regressionCommit: string | null;
};
export type Suppressed = { file: string; line: number; title: string; by: MemoryRef; how: 'model' | 'similarity' };
export type ReviewResult = {
  memoryOn: boolean;
  /** Set when Hindsight failed; the review still ran, just without memory. */
  memoryError: string | null;
  findings: Finding[];
  suppressed: Suppressed[];
  recalled: MemoryRef[];
  skippedFiles: string[];
  /** Comments pointing at files or lines that are not in the diff. */
  droppedFindings: number;
  llm: LlmUse;
};

const SYSTEM = `You are a senior engineer reviewing a pull request. You get a diff and sometimes TEAM MEMORY.
Rules:
- Comment only on added lines (marked "+"). Cite the new-file line number shown as L<n>.
- Real problems first: bugs, security, data loss, concurrency, missing error handling. Style nits last.
- TEAM MEMORY items have ids:
  R = comments this team REJECTED as noise. If you would raise one, still list it but set "suppressedBy" to that id.
  E = rules this team ALWAYS enforces. If the diff breaks one, report it and put the id in "memoryIds".
  B = past bugs. If the new code resembles one, report it, put the id in "memoryIds" and say how it is similar.
- Never set "suppressedBy" on a bug, security issue or data-loss risk.
- At most 8 findings, most important first. Keep "body" under 60 words. No problems means an empty list.
Answer with JSON only, shaped {"findings":[{"file","line","severity","category","title","body","suggestedFix","memoryIds","suppressedBy"}]}.
severity is one of blocker, major, minor, nit:
  blocker = security hole, data loss, money handled wrongly, or a crash in normal use.
  major = a bug or missing error handling that will fail in production.
  minor = a real but low-risk problem.
  nit = style, naming, logging, typing, magic numbers.
suggestedFix and suppressedBy are null when not needed.`;

export function classify(h: Hit): MemoryKind {
  const tags = h.tags ?? [];
  if (tags.includes('rejected')) return 'rejected';
  if (tags.includes('bug-history')) return 'bug';
  if (tags.includes('accepted') || tags.includes('enforced')) return 'enforced';
  // Tags may not survive Hindsight's fact extraction, so fall back to the wording. Rejected is checked first.
  // "reject" but not "rejections": bug reports mention unhandled promise rejections.
  if (/\b(reject(?:ed|s|ing)?|noise|nitpick\w*|not useful)\b/i.test(h.text)) return 'rejected';
  if (/\b(bug|fix(ed)?|regression|incident|root cause|outage)\b/i.test(h.text)) return 'bug';
  return 'enforced';
}

const stems = (s: string) => new Set((s.toLowerCase().match(/[a-z0-9]{4,}/g) ?? []).map((w) => w.slice(0, 5)));

/** Cheap safety net for when the model forgets to flag a rejected comment: shared word stems. */
export function similar(a: string, b: string): boolean {
  const A = stems(a);
  const B = stems(b);
  let shared = 0;
  for (const s of A) if (B.has(s)) shared++;
  return shared >= 3 && shared / Math.min(A.size, B.size) >= 0.5;
}

/** The recalled bug a finding looks like: needs 3 shared word stems, 2 of them found in no other recalled bug. */
function likelyBug(text: string, bugs: MemoryRef[]): MemoryRef | undefined {
  const mine = stems(text);
  const sets = bugs.map((b) => stems(b.text));
  let best: MemoryRef | undefined;
  let top = 0;
  bugs.forEach((b, i) => {
    const shared = [...mine].filter((w) => sets[i].has(w));
    const unique = shared.filter((w) => sets.every((o, j) => j === i || !o.has(w))).length;
    if (shared.length >= 3 && unique >= 2 && unique > top) [best, top] = [b, unique];
  });
  return best;
}

const SHA = /\b(?=[0-9a-f]*\d)[0-9a-f]{7,40}\b/;
const RANK = { blocker: 0, major: 1, minor: 2, nit: 3 } as const;

/** Turn the model's raw findings into final ones: check anchors, attach memory, apply suppression. */
export function settle(raw: RawFinding[], files: DiffFile[], refs: MemoryRef[]) {
  const byId = new Map(refs.map((r) => [r.id, r]));
  const rejected = refs.filter((r) => r.kind === 'rejected');
  const bugs = refs.filter((r) => r.kind === 'bug');
  const findings: Finding[] = [];
  const suppressed: Suppressed[] = [];
  let dropped = 0;

  for (const r of raw) {
    const file = findFile(files, r.file);
    const line = file ? nearestAdded(file, Math.round(r.line)) : null;
    if (!file || line === null) {
      dropped++; // hallucinated file or no changed line to hang it on
      continue;
    }
    const memory = r.memoryIds
      .map((id) => byId.get(id))
      .filter((m): m is MemoryRef => m !== undefined && m.kind !== 'rejected');
    // The model often forgets to cite a past bug it was shown, so also match the finding's wording against the recalled bugs.
    const bug = memory.some((m) => m.kind === 'bug') ? undefined : likelyBug(`${r.category} ${r.title} ${r.body}`, bugs);
    if (bug) memory.push(bug);
    const f: Finding = {
      file: file.path,
      line,
      severity: r.severity,
      category: r.category,
      title: r.title,
      body: r.body,
      suggestedFix: r.suggestedFix,
      memory,
      regressionCommit: memory.find((m) => m.kind === 'bug')?.text.match(SHA)?.[0] ?? null,
    };
    // Blockers and anything backed by an enforced rule or a past bug are never hidden.
    if (f.severity !== 'blocker' && memory.length === 0) {
      const named = r.suppressedBy ? byId.get(r.suppressedBy) : undefined;
      const by = named?.kind === 'rejected' ? named : rejected.find((m) => similar(`${r.category} ${r.title}`, m.text));
      if (by) {
        suppressed.push({ file: f.file, line, title: f.title, by, how: by === named ? 'model' : 'similarity' });
        continue;
      }
    }
    findings.push(f);
  }
  findings.sort((a, b) => RANK[a.severity] - RANK[b.severity]);
  return { findings, suppressed, dropped };
}

export async function recallMemory(store: MemoryStore, bankId: string, files: DiffFile[]): Promise<MemoryRef[]> {
  const paths = files.map((f) => f.path).join(', ');
  const code = files
    .flatMap((f) => f.lines.filter((l) => l.kind === 'add').map((l) => l.text))
    .join('\n')
    .slice(0, 800);
  const [a, b, c, rules] = await Promise.all([
    store.recall(bankId, `Review comments this team rejected as noise. Files: ${paths}`),
    store.recall(bankId, `Rules and conventions this team always enforces. Files: ${paths}`),
    store.recall(bankId, `Past bugs and fixes similar to this code:\n${code}`),
    store.directives(bankId),
  ]);
  const refs: MemoryRef[] = [];
  const count = { rejected: 0, enforced: 0, bug: 0 };
  const add = (kind: MemoryKind, text: string) => {
    if (count[kind] >= TAKE[kind]) return;
    count[kind]++;
    refs.push({ id: `${LETTER[kind]}${count[kind]}`, kind, text: text.replace(/\s+/g, ' ').slice(0, MAX_MEMORY_TEXT) });
  };
  // Directives first: they are the team's hard rules. Rules saved from the UI already start with their name.
  for (const r of rules) add('enforced', r.content.startsWith(r.name) ? r.content : `${r.name}: ${r.content}`);
  // Every query can return every kind of memory, so each kind takes from the query meant for it first.
  // Otherwise bug slots fill up with whatever the "rejected" query happened to return, not the bugs most like this code.
  const first = { rejected: [a, b, c], enforced: [b, a, c], bug: [c, a, b] } as const;
  for (const kind of ['rejected', 'enforced', 'bug'] as const) {
    const seen = new Set<string>();
    for (const h of first[kind].flat()) if (!seen.has(h.id) && seen.add(h.id) && classify(h) === kind) add(kind, h.text);
  }
  return refs;
}

function memoryBlock(refs: MemoryRef[]): string {
  if (!refs.length) return '';
  const part = (title: string, kind: MemoryKind) =>
    refs.some((r) => r.kind === kind)
      ? `${title}\n${refs.filter((r) => r.kind === kind).map((r) => `${r.id}: ${r.text}`).join('\n')}\n`
      : '';
  return (
    '\nTEAM MEMORY\n' +
    part('Rejected as noise (R):', 'rejected') +
    part('Always enforced (E):', 'enforced') +
    part('Past bugs (B):', 'bug')
  );
}

export async function reviewDiff(
  store: MemoryStore,
  bankId: string,
  diffText: string,
  opts: { memory: boolean },
): Promise<ReviewResult> {
  const files = parseDiff(diffText);
  if (!files.length) throw new Error('No added lines found in this diff, so there is nothing to review.');
  const { text, included, skipped } = renderForLlm(files, MAX_DIFF_CHARS);

  let recalled: MemoryRef[] = [];
  let memoryError: string | null = null;
  if (opts.memory) {
    try {
      recalled = await recallMemory(store, bankId, files);
    } catch (err) {
      memoryError = (err as Error).message; // degrade visibly: review without memory, tell the user
    }
  }

  const out = await askJson(SYSTEM, `PULL REQUEST DIFF\n${text}${memoryBlock(recalled)}`, LlmFindings, llmFindingsJsonSchema);
  const reviewed = files.filter((f) => included.includes(f.path));
  const { findings, suppressed, dropped } = settle(out.data.findings, reviewed, recalled);
  return {
    memoryOn: opts.memory,
    memoryError,
    findings,
    suppressed,
    recalled,
    skippedFiles: skipped,
    droppedFindings: dropped,
    llm: { model: out.model, mode: out.mode, ms: out.ms },
  };
}
