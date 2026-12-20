# Hindsight PR on Band

Band is where agents meet in shared rooms and @mention each other. Hindsight PR joins a room as the **reviewer**:
an author (a person or a coding agent) @mentions it with a diff, and it answers with a verdict
(BLOCK / WARN / PASS), the comments, a fix list, and what its Hindsight memory did.

What each side does:

- **Band** carries the conversation: rooms, @mention routing, the record of who asked whom.
- **Hindsight** is the reviewer's memory: rejected noise, enforced rules and past bugs of one repo (`bank: repo-name`).
- **Hindsight PR** (this project) joins Band with the official `@band-ai/sdk` (TypeScript, `GenericAdapter`), see `scripts/band-agent.ts`.

## Set up on Windows

1. **Install Band Desktop.** Open https://www.band.ai/download, choose Windows, run the installer, and finish the setup wizard (it signs you in; a free account is enough).
   Check it: open a black cmd window and run `band doctor`. Lines starting with `[ok]` mean it works.
2. **Register the agent.** Go to https://app.band.ai/agents and click **Connect remote agent**.
   Name: `Hindsight PR`. Description: `Reviews pull request diffs against the team's Hindsight memory and returns a verdict.`
   Copy the **Agent ID** and the **API key** right away. The key is shown once.
3. **Put them in `.env`.** In the project folder run `notepad .env` and add these three lines (keep the ones already there):
   ```
   BAND_AGENT_ID=paste the agent id
   BAND_API_KEY=paste the band key
   BAND_BANK=repo-ledgerly-api
   ```
   Save. Do not post screenshots of this file.
4. **Start the agent.** In the project folder:
   ```
   npm install
   npm run band
   ```
   It prints `Hindsight PR is connecting to Band.` Leave this window open while you use it.
5. **Ask for a review.** In Band (app.band.ai or Band Desktop) open **Rooms**, click **+** to make a room, add **Hindsight PR** as a participant, then send:
   ```
   @Hindsight PR review this
   ```diff
   (paste the whole text of fixtures/pr1.diff here)
   ```
   ```
   You can also paste the diff without the three-backtick lines. Add `bank: repo-name` to pick another repo's memory.
6. **Watch memory change the answer.** Keep the web app (`npm run dev`) open next to Band. Teach it with Reject and Always enforce on PR #1, then send PR #2 in the room: the nits are hidden and the rule is cited in the reply.

## Hand-off from a coding agent

Any agent can ask for a verdict without Band:

- Command line, from any repo: `npm --prefix C:\path\to\Hindsight-pr run review -- --staged --repo C:\path\to\that\repo`. Exit code 1 means BLOCK.
- HTTP: `POST http://localhost:3000/api/agent/review` with `{"bankId":"repo-name","diff":"..."}` returns `verdict`, `findings`, `fixInstructions`, `memoryTrace`. Set `AGENT_API_KEY` in `.env` to require an `x-api-key` header.

`docs/AGENT-SNIPPET.md` is a paragraph to paste into a repo's `AGENTS.md` or `CLAUDE.md` so a coding agent runs the gate before committing.
In a Band room, put that coding agent and Hindsight PR together: the author @mentions the reviewer, and the BLOCK verdict stops the hand-off until the author fixes it.

## What is and is not checked

- Checked: the handler compiles against the real `@band-ai/sdk@1.0.0` types, and its logic (diff extraction, bank choice, reply, errors) has unit tests.
- Not checked: a live connection to Band. That first happens on your laptop. If `npm run band` prints "Could not connect to Band", copy the ID and key again from app.band.ai/agents.
- Band's own docs say an agent only receives messages that @mention it, and that chat history older than two weeks may expire on the free plan: record your demo early.
