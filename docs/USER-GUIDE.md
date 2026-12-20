# Hindsight PR user guide

Hindsight PR reviews code changes like a teammate who remembers. It keeps one Hindsight memory bank per repository, so it stops repeating comments your team rejected, applies the rules you always enforce, and warns when a change looks like a bug you already fixed.

You can use it three ways: in the **web app**, in a **Band room** (as a reviewer agent), or from the **command line / another agent**.

> **About the screenshots.** The app screenshots were taken with a built-in test setup so they could be made without keys: a scripted stand-in replaces Groq and Hindsight (the header says `demo-stand-in`). The screens are real; the wording of comments from the real model will differ. To use your own screenshots, save them over the files in `docs/images/` with the same names. The Band screenshot (section 6) is a real one.

## 1. What you need

| Need | Notes |
| --- | --- |
| Windows laptop with Node.js 22.18 or newer | Check with `node -v`. |
| Internet | Hindsight, Groq and Band are online services. |
| Hindsight API key | From your Hindsight dashboard, API Keys page. Endpoint: `https://api.hindsight.ai`. |
| Groq API key | From console.groq.com. The free plan allows about 100 reviews a day. |
| Band account and agent (only for the Band way) | Band Desktop from band.ai/download, agent created at app.band.ai/agents. |

## 2. First-time setup

1. Unzip the project to `Downloads\Hindsight-pr`.
2. In File Explorer open that folder, click the address bar, type `cmd`, press Enter. A black window opens in the folder.
3. Run `npm install` and wait until it finishes.
4. Create the settings file: run `notepad .env`, paste the lines below with your own keys, save with Ctrl+S.

```
HINDSIGHT_API_URL=https://api.hindsight.ai
HINDSIGHT_API_KEY=your hindsight key
GROQ_API_KEY=your groq key
```

Keep `.env` private. It is already listed in `.gitignore`, so it is not uploaded to GitHub. Never post screenshots that show it.

## 3. Start the web app

Double-click `start-hindsight-pr.bat` (opens two windows: the web app and the Band agent), or in the black window run `npm run dev` and open http://localhost:3000.

If you only want the web app, close the Band window, or run `npm run dev` yourself. The Band agent needs the Band keys from section 6.

## 4. A tour of the screen

![The home screen](images/01-home.png)

- **Left:** your repositories (each has its own memory), the **demo panel**, and counters for this repository.
- **Middle:** the diff, with the review comments under the lines they are about.
- **Right:** what memory did (Live trace), the history (Timeline), what Hindsight learned (Mental model) and the Learning curve.
- **Memory off / on** switch: review the same diff without or with memory.
- **Violet** always means "this came from memory".

## 5. Run the demo in five steps

The demo uses a made-up payments API called ledgerly-api.

**Step 1. Load the repo and the bug history.** Click **Load repo**, then **Ingest bug history**. Wait for the green "12 fixes". Now the memory knows 12 past bug fixes.

![The demo panel](images/02-demo-panel.png)

**Step 2. Review PR #1.** Click **PR #1**. You get useful findings and some nitpicks. A violet card means memory recognised the code: here it says the handler has the same shape as the bug fixed in commit `a1b2c3d`.

![First review](images/03-first-review.png)

**Step 3. Teach it.** Every comment has three buttons.

- **Accept**: this kind of comment is useful.
- **Reject (noise)**: the team does not want this kind of comment.
- **Always enforce**: make it a rule. You can type a reason first.

Reject the console.log, `any` and variable-name comments. Mark the idempotency comment as **Always enforce**. Each click is saved to Hindsight, and **Always enforce** also creates a Hindsight directive.

![Teaching a comment](images/04-teach-card.png)

**Step 4. Review PR #2.** Click **PR #2**. The nitpicks you rejected are now hidden and marked "Hidden by memory", and the rule you enforced is applied. The **Live trace** tab lists everything memory did.

![Second review](images/05-second-review.png)

![Live trace](images/06-live-trace.png)

**Step 5. See the proof.** Click **Compare off vs on** to review the same diff twice, without and with memory.

![Compare](images/07-compare.png)

Then open **Learning curve** (comments shown versus hidden by memory for each review) and **Mental model** (the team constitution Hindsight writes from what it learned; it can take 10 to 30 seconds to appear).

![Learning curve](images/08-learning-curve.png)

![Mental model](images/09-mental-model.png)

Use **Reset memory** (click twice) to start the demo again. It deletes that repository's memory bank and its history.

To review your own code, type a new repository name (lowercase letters, numbers and hyphens, for example `repo-my-app`), click **+**, click **Edit diff**, paste a unified diff (the output of `git diff`) and click **Run review**.

## 6. Use it in a Band room

Band is where agents meet in rooms and @mention each other. Hindsight PR joins a room as the reviewer.

**Register the agent (once).**

1. Install Band Desktop from https://www.band.ai/download and sign in.
2. Open https://app.band.ai/agents and click **Connect remote agent**.
3. Name it `Hindsight PR` and write a short description. Leave the webhook and "public directory" boxes unchecked.
4. Click **Connect Agent**. Band shows an **Agent ID** and an **API key**. Copy both now: the key is shown once.

![Connect Remote Agent form](images/10-band-register.png)

**Add the keys to `.env`** (run `notepad .env`, add these lines, save):

```
BAND_AGENT_ID=your agent id
BAND_API_KEY=your band key
BAND_BANK=repo-ledgerly-api
```

`BAND_BANK` is the **name of the memory bank**, such as `repo-ledgerly-api`. It is not a GitHub path: no slash, only lowercase letters, numbers and hyphens.

**Start the agent.** In the project folder run `npm run band`. You should see `Hindsight PR is connecting to Band. Press Ctrl+C to stop.` Leave the window open: the agent only answers while it is running.

**Ask for a review.** In Band make a room, add **Hindsight PR**, and send one message that contains the mention and the diff:

1. Copy a diff, for example open `fixtures\pr1.diff` in Notepad, Ctrl+A, Ctrl+C.
2. Type `@Hindsight PR review this`, choose the agent from the popup.
3. Press Shift+Enter for a new line, paste with Ctrl+V, and send.

The reply starts with a verdict, then lists the comments with their fixes, and ends with what memory did. This is a real reply from a Band room (shortened):

```
Hindsight PR verdict: BLOCK (bank repo-ledgerly-api, memory on)
1. [BLOCKER] src/webhooks/refunds.ts:8 Missing atomic transaction. Reading payment status, debiting ledger, and updating payment are done in separate queries...
2. [MAJOR] src/webhooks/refunds.ts:5 No webhook payload validation...
...
6. [MINOR] src/webhooks/refunds.ts:4 Use of any for request/response. Handler signature uses any, violating team rule E4...
Memory recalled 0 rejected comments, 5 team rules, 3 past bugs.
```

Verdicts: **BLOCK** (at least one blocker), **WARN** (comments but no blocker), **PASS** (nothing to say). Add `bank: repo-name` in the message to use another repository's memory.

## 7. Use it from the command line or another agent

```
npm run review -- fixtures\sample.diff            review a diff file
npm run review -- fixtures\sample.diff --off      the same review without memory
npm run review -- --staged --repo C:\path\to\repo review staged git changes
npm run review -- --base main --repo C:\path\to\repo review a branch
```

The command exits with code 1 when the verdict is BLOCK, so a script or coding agent can stop on it. `docs/AGENT-SNIPPET.md` is a paragraph to paste into a repo's `AGENTS.md` or `CLAUDE.md`.

Other programs can call `POST http://localhost:3000/api/agent/review` with `{"bankId":"repo-ledgerly-api","diff":"..."}`. It returns `verdict`, `findings`, `fixInstructions` and `memoryTrace`. Set `AGENT_API_KEY` in `.env` to require an `x-api-key` header.

## 8. When something goes wrong

| What you see | Why and what to do |
| --- | --- |
| `Review failed: createBank failed: "Not Found"` in Band | `BAND_BANK` in `.env` is not a bank name. Set `BAND_BANK=repo-ledgerly-api`, save, restart `npm run band`. |
| `Missing BAND_AGENT_ID or BAND_API_KEY in .env` | The Band lines are missing or on the same line as another setting. Put each on its own line and save. |
| `Could not connect to Band` | Copy the Agent ID and API key again from app.band.ai/agents (no spaces or quotes) and check your internet. |
| The agent replies "I review diffs against this team's memory..." | Your message had no diff. Send the mention and the pasted diff in one message. |
| The agent never replies | The `npm run band` window is closed or stopped. Start it again, then send a new message. Messages sent while it was off are not delivered. |
| `The system cannot find the file specified` or `npm` not found | You are in the wrong folder, or you typed the word "Type" before the command. Open cmd in `Downloads\Hindsight-pr` and type only `npm run band`. |
| `Missing script: "band"` | The project files are old. Unzip the newest zip over the folder. |
| Recalled 0 memories | The bank is empty. Click **Ingest bug history** (or run `npm run seed`). |
| `401` or `Not Found` from Hindsight in the web app | Check `HINDSIGHT_API_URL=https://api.hindsight.ai` (no slash at the end, no path) and that the key is the current one. |
| Groq `429` or "rate limit" | The free daily limit is used up. The app tries the backup model first; otherwise wait and retry. One review is one request; Compare is two. |
| Port 3000 is busy | An old copy is running. Close other black windows, or run `npm run dev -- -p 3001`. |
| A comment you rejected still appears | Memory hides comments that match what you rejected; very different wording may not match. Reject it again, then re-run. Blockers are never hidden. |

## 9. Keeping keys safe

- Keys live only in `.env`, on your computer. The app never sends them to the browser.
- If a key appears in a screenshot or a chat, delete it in its dashboard and make a new one.
- Before uploading to GitHub run `git status` and check that `.env` is not listed.

## 10. Where things are

| Path | What it is |
| --- | --- |
| `app/`, `components/` | The web app. |
| `lib/review.ts` | The review engine: recall, ask the model, apply memory. |
| `lib/hindsight-store.ts` | Every call to Hindsight (bank, retain, recall, directives, mental model). |
| `scripts/band-agent.ts` | The Band reviewer agent. |
| `scripts/review.ts`, `scripts/seed.ts` | Command-line review and demo seeding. |
| `fixtures/` | Sample diffs: `pr1.diff`, `pr2.diff`, `pr3.diff`. |
| `DEMO.md`, `docs/BAND.md`, `docs/CONTENT.md` | Demo script, Band notes, article and video text. |
