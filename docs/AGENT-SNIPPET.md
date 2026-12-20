# Paste into AGENTS.md or CLAUDE.md of the repo you want reviewed

## Review gate (Hindsight PR)

Before every commit, stage your changes and run:

    npm --prefix C:\path\to\Hindsight-pr run review -- --staged --repo C:\path\to\this\repo

(Replace both paths with the real ones. Use `--bank repo-name` to pick this repo's memory.)

- Exit code 1, `VERDICT: BLOCK`: fix every [BLOCKER], `git add` again, run it again. Do not commit on BLOCK.
- `VERDICT: WARN`: fix the [MAJOR] items, mention the rest in the commit message.
- `VERDICT: PASS`: commit.

Comments tagged "REGRESSION" resemble a bug this team already fixed once. Treat them as blockers.
