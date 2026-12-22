# Hindsight PR

Code-review agent that learns a team's standards from Accept / Reject / Always Enforce clicks, using Vectorize Hindsight memory.

Built for HackWithHyderabad 4.0. Every AI reviewer starts each pull request from zero: it repeats comments your team already
rejected and forgets bugs you already fixed. Hindsight PR keeps one Hindsight memory bank per repository, so it reviews like a
teammate who has been there since the first commit.

```mermaid
flowchart LR
    A[Author: person or coding agent] -->|diff| B[Hindsight PR]
    subgraph HPR["Hindsight PR"]
      B --> C[1 Recall]
      C --> D[2 Review with Groq]
      D --> E[3 Settle: hide rejected noise, flag regressions]
    end
    C <-->|recall| H[(Hindsight bank repo-name)]
    F[Accept / Reject / Always enforce] -->|retain + directive| H
    H -->|mental model: team constitution| G[Memory panel]
    E -->|verdict + comments + memory trace| A
    BAND[Band room: @mention] <--> B
    CLI[CLI gate: exit 1 on BLOCK] --> B
```

Three ways in: the web app, a **Band** room (`npm run band`), or a script or agent (`/api/agent/review`, `npm run review -- --staged`).

## Run

```
npm install
npm run dev                                     # the app: http://localhost:3000
npm run seed                                    # (optional) put the 12 demo bug fixes into repo-ledgerly-api
npm test                                        # 40 tests, offline, no keys needed
npm run selftest                                # real Hindsight: retain, recall, directive, mental model
npm run review -- fixtures/sample.diff          # review WITH memory (real Hindsight + Groq)
npm run review -- fixtures/sample.diff --off    # the same review WITHOUT memory
npm run review -- --staged --repo <folder>      # review git changes; exit code 1 on a blocker
npm run band                                    # join Band as a reviewer agent (docs/BAND.md)
```

Offline demo of the UI with no keys: `set HINDSIGHT_MOCK=1` (Windows cmd) before `npm run dev`. Reviews still need `GROQ_API_KEY`.

`.env` (copy from `.env.example`): `HINDSIGHT_API_URL`, `HINDSIGHT_API_KEY`, `GROQ_API_KEY`; for Band also `BAND_AGENT_ID`, `BAND_API_KEY`.
Other agents call `POST /api/agent/review` (`{bankId, diff}` returns verdict, findings, fixInstructions, memoryTrace).
Review flags: `--off` no memory, `--mock` fake Hindsight, `--json` raw output, `--bank <id>` (default `selftest-bank`).

## The app (`app/`, `components/`)

Three columns: repositories and counters on the left, the diff with inline comments in the middle, memory on the right.
Each comment has **Accept**, **Reject (noise)** and **Always enforce**, with an optional reason. Each click is saved to Hindsight
(`/api/feedback`). Comments memory hid, and comments memory raised (with the past bug's commit), are marked in violet.
Right panel: **Live trace** (what memory did in this session), **Timeline** (reviews and decisions, kept in `.data/`), **Team mental model** (the Hindsight constitution and the always-enforced rules).
The **Memory off / on** switch runs the same diff with or without recall. **Compare off vs on** runs it both ways side by side.

**Demo simulator** (left column): Load repo, Ingest bug history (12 fix commits of a made-up payments API), three sequential PRs, Reset memory.
**Learning curve** (right panel) plots, per review, the comments you saw and the ones memory kept off your screen.
The 60-second walkthrough is in `DEMO.md`.

## How a review works (`lib/review.ts`)

1. Parse the diff (`lib/diff.ts`) and show the model real new-file line numbers.
2. Recall from Hindsight: comments the team rejected, rules they always enforce (directives), similar past bugs.
3. Ask Groq for findings as strict JSON (`lib/llm.ts`). `openai/gpt-oss-120b` first, `qwen/qwen3.8-27b` if it is missing or rate-limited.
4. `settle()` applies the memory:
   - a comment the team already rejected is **suppressed** and counted, with the memory that caused it;
   - blockers and anything backed by an enforced rule or past bug are never hidden;
   - a comment that matches a past bug gets the commit it resembles (**regression**);
   - comments pointing at lines outside the diff are snapped to a changed line or dropped.
5. If Hindsight fails, the review still runs and says memory was skipped.

Groq's free tier is small (about 8K tokens/minute, 100 requests/day for gpt-oss-120b), so one review is one request and the diff is capped at about 8,000 characters.

## How Hindsight is used

| Hindsight feature | Where | Used for |
| --- | --- | --- |
| `createBank` | `lib/hindsight-store.ts` `ensureBank` | one bank per repo (`repo-<name>`) |
| `retain` | `retain` | every Accept / Reject decision, every past bug-fix commit |
| `recall` | `recall`, called from `lib/review.ts` | before a review: rejected noise, enforced rules, similar past bugs |
| `createDirective` | `addDirective` | "Always Enforce" rules |
| mental model + `getMentalModel` | `constitution` | the "Team Coding Constitution", rebuilt as memory grows |

`lib/memory.ts` is the only interface the rest of the app uses. `lib/mock-store.ts` is an offline stand-in.

## Band

Hindsight PR joins a Band room as the reviewer agent, using the official `@band-ai/sdk` (`scripts/band-agent.ts`). An author @mentions it with a diff;
it replies with a verdict (BLOCK / WARN / PASS), the comments, a fix list and what memory did. Setup: `docs/BAND.md`.

## Known limits

- Hindsight decides what to return from `recall`. Wording of recalled memories decides if one counts as a rejection or a bug, so a new kind of feedback may need a rule in `classify` (`lib/review.ts`).
- Groq's free tier (about 100 requests a day) limits how often you can demo. One review is one request, Compare is two.
- Online, the site is protected by one shared password (`APP_PASSWORD`) and the agent endpoint by one shared key (`AGENT_API_KEY`). Fine for a demo, use real accounts before real users. On a free host the review timeline resets when the service sleeps; the memory itself lives in Hindsight and stays.
- The Band agent has unit tests but no automated test against live Band.

## More

`docs/USER-GUIDE.md` the step-by-step guide with screenshots. `docs/DEPLOY.md` put it online. `DEMO.md` the 60-second demo. `docs/BAND.md` Band setup. `docs/AGENT-SNIPPET.md` gate for coding agents. `docs/CONTENT.md` article, social post, video script.
