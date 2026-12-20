# 60-second demo script

Made-up repository: **ledgerly-api**, a payments API. Memory bank: `repo-ledgerly-api`.

## Before you record (once, about 40 seconds)

1. `npm run dev`, open http://localhost:3000.
2. **Reset memory** (click twice). The bank is now empty.
3. **Load repo**, then **Ingest bug history**. Wait for the green "12 fixes".
4. Do one full dry run (steps below), then **Reset memory** again and re-ingest. A dry run shows what the model says today, so nothing surprises you on camera.

Each review is one Groq request and Groq's free tier allows about 100 a day, so keep dry runs to two or three. Compare uses two requests.

## The demo

| Time | Click | Say |
| --- | --- | --- |
| 0:00 | Show the left column | "One Hindsight memory bank per repository. This one already knows 12 past bug fixes." |
| 0:05 | **PR #1** | "First review. Useful findings, plus the usual nitpicks. The violet card is memory: this handler has the shape of the bug fixed in commit a1b2c3d." |
| 0:15 | **Reject (noise)** on the console.log, `any` and variable-name comments. **Always enforce** on the idempotency comment. | "I tell it what I don't want and what I always want. Each click is a `retain` in Hindsight, and the enforced rule becomes a directive." |
| 0:30 | **PR #2** | "Same team, new PR. The nits are gone, marked 'Hidden by memory', and the idempotency rule is applied." Point at the **Live trace** tab: what was recalled, what it hid. |
| 0:42 | **PR #3** | "A statement report. Hindsight recalls two old fixes, floating-point money and local-time cutoffs, and cites their commits." |
| 0:50 | **Compare off vs on** | "Same diff, with and without memory. Fewer nits, more cited bugs." |
| 0:55 | **Learning curve** tab, then **Mental model** tab | "The curve is real review history. The mental model is the team constitution Hindsight wrote from what it was taught." |

## What to know

- Hindsight calls used: `createBank` per repo, `retain` for every click and every bug fix, `recall` before every review, `createDirective` for Always enforce, a mental model for the constitution.
- The model's wording varies from run to run. If a nit you expect does not appear, reject whichever nits do. If a regression is not cited, check the Live trace for which memories were recalled.
- The mental model is written by Hindsight in the background and can take 10 to 30 seconds after a decision.
- **Reset memory** deletes the whole `repo-...` bank in Hindsight and this app's history for it. It asks for a second click.
