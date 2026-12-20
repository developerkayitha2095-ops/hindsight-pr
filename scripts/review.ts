// Review a diff.  npm run review -- fixtures/sample.diff [--off] [--mock] [--json] [--bank <id>]
//                 npm run review -- --staged | --base main [--repo <folder>]   (reviews git changes; exit code 1 on a blocker)
//   --off   no memory (generic review)      --mock  fake in-memory Hindsight (Groq is still real)
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { verdictOf } from '../lib/agent.ts';
import { createStore } from '../lib/memory.ts';
import { reviewDiff } from '../lib/review.ts';

const args = process.argv.slice(2);
const bankAt = args.indexOf('--bank');
const bank = bankAt >= 0 ? args[bankAt + 1] : 'selftest-bank';
const value = (flag: string) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : undefined);
const base = value('--base');
const repo = value('--repo');
const diffPath = args.find((a, i) => !a.startsWith('--') && !['--bank', '--base', '--repo'].includes(args[i - 1] ?? ''));
const fromGit = args.includes('--staged') || base !== undefined;
if (!diffPath && !fromGit) {
  console.log('Usage: npm run review -- <diff file> | --staged | --base <branch> [--repo <folder>] [--off] [--mock] [--json] [--bank <id>]');
  process.exit(1);
}

try {
  const memory = !args.includes('--off');
  const store = createStore({ mock: args.includes('--mock') });
  const diff = fromGit
    ? execFileSync('git', ['diff', ...(base ? [`${base}...HEAD`] : ['--staged'])], { cwd: repo, encoding: 'utf8', maxBuffer: 20_000_000 })
    : readFileSync(diffPath!, 'utf8');
  const r = await reviewDiff(store, bank, diff, { memory });
  const verdict = verdictOf(r.findings);
  if (verdict === 'block') process.exitCode = 1; // lets a script or another agent stop on a blocker

  if (args.includes('--json')) {
    console.log(JSON.stringify({ verdict, ...r }, null, 2));
    process.exit(process.exitCode ?? 0);
  }
  console.log(`Review of ${diffPath ?? (base ? `${base}...HEAD` : 'staged changes')} | memory ${memory ? 'ON' : 'OFF'} | bank ${bank} (${store.mode})`);
  console.log(`Model: ${r.llm.model} (${r.llm.mode} mode, ${r.llm.ms} ms)`);
  if (r.memoryError) console.log(`!! Memory failed, reviewed WITHOUT it: ${r.memoryError}`);
  if (r.skippedFiles.length) console.log(`!! Too big for one request, not reviewed: ${r.skippedFiles.join(', ')}`);

  console.log(`VERDICT: ${verdict.toUpperCase()}`);
  console.log(`\nFINDINGS (${r.findings.length})`);
  for (const f of r.findings) {
    console.log(`\n[${f.severity.toUpperCase()}] ${f.file}:${f.line}  ${f.title}   (${f.category})`);
    console.log(`    ${f.body}`);
    if (f.suggestedFix) console.log(`    fix: ${f.suggestedFix}`);
    if (f.regressionCommit) console.log(`    >> REGRESSION: resembles a past bug fixed in ${f.regressionCommit}`);
    for (const m of f.memory) console.log(`    memory ${m.id}: ${m.text.slice(0, 110)}`);
  }
  if (!r.findings.length) console.log('  (none)');

  if (memory) {
    console.log(`\nSUPPRESSED BY MEMORY (${r.suppressed.length})`);
    for (const s of r.suppressed) {
      console.log(`  - ${s.file}:${s.line} "${s.title}" matched ${s.by.id} (${s.how}): ${s.by.text.slice(0, 90)}`);
    }
    const n = (k: string) => r.recalled.filter((m) => m.kind === k).length;
    console.log(`\nMemory shown to the model: ${n('rejected')} rejected, ${n('enforced')} enforced, ${n('bug')} past bugs`);
  }
  if (r.droppedFindings) console.log(`(${r.droppedFindings} comment(s) dropped: not on a changed line)`);
} catch (err) {
  console.error('\nReview failed:\n' + (err as Error).message);
  process.exit(1);
}
