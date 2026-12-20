import type { ReviewResult } from './review.ts';

export type Verdict = 'block' | 'warn' | 'pass';

/** block = at least one blocker, warn = comments left, pass = nothing to say. */
export const verdictOf = (findings: ReviewResult['findings']): Verdict =>
  findings.some((f) => f.severity === 'blocker') ? 'block' : findings.length ? 'warn' : 'pass';

/** What another agent needs: the verdict, the comments, a to-do list for the author, and proof of what memory did. */
export function agentResult(r: ReviewResult) {
  const kind = (k: string) => r.recalled.filter((m) => m.kind === k).length;
  return {
    verdict: verdictOf(r.findings),
    findings: r.findings.map(({ file, line, severity, category, title, body, suggestedFix, regressionCommit }) => ({
      file, line, severity, category, title, body, suggestedFix, regressionCommit,
    })),
    fixInstructions: r.findings.map((f, i) => `${i + 1}. ${f.file}:${f.line} ${f.title}. ${f.suggestedFix ?? f.body}`).join('\n'),
    memoryTrace: {
      memoryOn: r.memoryOn,
      memoryError: r.memoryError,
      recalled: { rejected: kind('rejected'), enforced: kind('enforced'), bugs: kind('bug') },
      hiddenByMemory: r.suppressed.map((s) => ({ title: s.title, because: s.by.text })),
      regressions: r.findings.flatMap((f) => (f.regressionCommit ? [f.regressionCommit] : [])),
    },
  };
}
export type AgentResult = ReturnType<typeof agentResult>;

/** Pulls a unified diff out of a chat message: a ``` block, or everything from the first "diff --git" / "--- " line. */
export function extractDiff(text: string): string | null {
  const fence = text.match(/```(?:diff|patch)?[^\S\n]*\n([\s\S]*?)```/);
  const body = fence ? fence[1] : text.slice(Math.max(0, text.search(/^(diff --git|--- )/m)));
  return /^\+\+\+ /m.test(body) ? body : null;
}

const cut = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

/** The room message: verdict first, then each comment, then what memory did. */
export function formatReply(a: AgentResult, bankId: string): string {
  const t = a.memoryTrace;
  const head = `**Hindsight PR verdict: ${a.verdict.toUpperCase()}** (bank ${bankId}, memory ${t.memoryOn && !t.memoryError ? 'on' : 'off'})`;
  const lines = a.findings.map((f, i) => {
    const sha = f.regressionCommit ? ` Resembles a bug fixed in ${f.regressionCommit}.` : '';
    const fix = f.suggestedFix ? `\n   Fix: ${cut(f.suggestedFix, 200)}` : '';
    return `${i + 1}. [${f.severity.toUpperCase()}] ${f.file}:${f.line} ${f.title}. ${cut(f.body, 160)}${sha}${fix}`;
  });
  const out = [head, ...(lines.length ? lines : ['No comments.'])];
  if (t.memoryError) out.push(`Memory failed, so this review ran without it: ${t.memoryError}`);
  else if (t.memoryOn) {
    out.push(`Memory recalled ${t.recalled.rejected} rejected comments, ${t.recalled.enforced} team rules, ${t.recalled.bugs} past bugs.`);
    if (t.hiddenByMemory.length) out.push(`Hidden because the team rejected them before: ${t.hiddenByMemory.map((h) => `"${h.title}"`).join(', ')}.`);
  }
  return out.join('\n');
}

const HELP = 'I review diffs against this team\'s memory. @mention me with a diff in a ```diff block. Add "bank: repo-name" to choose which repo\'s memory to use.';

type Turn = {
  message: { content: string; senderId: string };
  tools: { sendMessage(content: string, mentions: { id: string }[]): Promise<unknown> };
};

/** The Band handler: diff in, verdict out. Every failure becomes a reply, because a silent agent looks broken in a room. */
export function reviewTurn(review: (bankId: string, diff: string, label: string) => Promise<ReviewResult>, defaultBank: string) {
  return async ({ message, tools }: Turn) => {
    const reply = (text: string) => tools.sendMessage(text, [{ id: message.senderId }]);
    const diff = extractDiff(message.content);
    if (!diff) return void (await reply(HELP));
    const bank = message.content.match(/\bbank[:=]\s*([a-z0-9][a-z0-9-]{1,62})/i)?.[1].toLowerCase() ?? defaultBank;
    try {
      await reply(formatReply(agentResult(await review(bank, diff, 'Band room')), bank));
    } catch (err) {
      await reply(`Review failed: ${(err as Error).message}`);
    }
  };
}
