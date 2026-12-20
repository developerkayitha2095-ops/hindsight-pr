# Content for the submission

Fill the [brackets] with your real numbers from your own recording before you publish. Do not publish a number you did not see.

## 1. How Hindsight memory is used (paste into the submission form)

Hindsight PR keeps one Hindsight memory bank per repository (`repo-<name>`).

- **Retain**: every past bug-fix commit, and every Accept, Reject (noise) and Always enforce click, is saved as a memory with tags.
- **Recall**: before each review it recalls three things: comments the team rejected, rules they always enforce, and past bugs that look like the code in the diff.
- **Directives**: "Always enforce" also creates a Hindsight directive, so the rule is applied to every later review.
- **Mental model**: Hindsight writes a "Team Coding Constitution" from the bank. The app shows it and rebuilds it as memory grows.
- **Effect**: a comment the team already rejected is hidden (and counted). A comment that matches a past bug is raised with the commit it resembles. Blockers are never hidden. The Live trace, Timeline and Learning curve show this per review.

Band: Hindsight PR joins a Band room as a reviewer agent (`@band-ai/sdk`). An author @mentions it with a diff and gets a verdict, comments, a fix list and the memory trace back in the room.

## 2. Article (about 600 words)

**Title: My AI code reviewer kept making the same comments, so I gave it a memory**

Every AI code reviewer I have tried has the same problem. Review a pull request and it leaves ten comments. Three are useful. Seven are things like "remove this console.log" and "rename this variable". You dismiss them. The next pull request, it leaves the same seven. It forgets everything between reviews.

A real teammate does not work like that. After a month they know which nitpicks your team ignores, which rules are not negotiable, and which bug you fixed twice already.

For HackWithHyderabad 4.0 I built Hindsight PR, a code reviewer that learns this from memory.

**How it works**

Each repository gets its own memory bank in Vectorize Hindsight. Before the review, the agent recalls three kinds of memory: comments your team rejected as noise, rules you told it to always enforce, and past bugs that look like the code in the diff. Then Groq's `gpt-oss-120b` reviews the diff with that memory in front of it.

After the model answers, a small piece of plain code applies the memory. A comment your team already rejected is hidden, and the screen says how many were hidden and why. A comment that matches a past bug is marked as a regression with the commit it resembles. Blockers are never hidden, no matter what memory says.

Every comment has three buttons: Accept, Reject (noise) and Always enforce. Each click is saved to Hindsight. Always enforce also creates a Hindsight directive. Hindsight then writes a short "team constitution" from everything it learned, and the app shows it.

**What it looks like**

I made a small payments API called ledgerly-api and fed the bank 12 real-looking bug-fix commits: missing idempotency on webhooks, floating-point money, local-time month cutoffs.

- PR #1 was reviewed with no teaching. It left [N] comments, including nits, and one violet card: "this handler has the shape of the bug fixed in commit a1b2c3d".
- I rejected the nits and marked the idempotency comment as Always enforce.
- PR #2 had the same kinds of nits. This time [M] comments were hidden by memory, and the rule I enforced was cited.
- PR #3 touched money and dates. Hindsight recalled the two old fixes, and the review cited both commits.

A "Compare off vs on" button runs the same diff with and without memory so the difference is visible. A learning curve shows how many comments memory kept off the screen on each review.

**Where Band fits**

Hindsight PR also runs as an agent in a Band room. A person or a coding agent @mentions it with a diff and gets a verdict back: BLOCK, WARN or PASS, plus a fix list. A BLOCK stops the hand-off until the author fixes the problem. The same check runs from the command line with exit code 1 on a blocker, so any agent that can run a command can use it.

**What I learned**

Memory changes what a review tool is. Without it, a reviewer is a stateless function. With it, the reviewer improves with your decisions, and you can see why it said what it said. The hardest part was not storing memories but deciding which kind each recalled memory is, and making sure memory can hide noise without ever hiding a real problem.

Code: [GitHub link]. Demo: [video link].

## 3. Social post

**LinkedIn / X (long)**

Every AI code reviewer I know forgets everything between pull requests. It repeats comments your team rejected last week and misses the bug you fixed last month.

For #HackWithHyderabad I built Hindsight PR: a reviewer with a memory bank per repo, on @VectorizeIO Hindsight.

- Reject a nit once, and it stops showing up.
- "Always enforce" turns a comment into a rule.
- A change that looks like an old bug gets flagged with the commit that fixed it.
- It works inside a @Band room: @mention it with a diff, get a verdict back.

Demo: [video link]
Code: [GitHub link]

**X (short)**

My AI code reviewer used to repeat the same nitpicks on every PR. I gave it a Hindsight memory per repo: reject a comment once and it's gone, enforce a rule and it sticks, and old bugs get flagged with their fix commit. Works in a Band room too. [video link] [GitHub link] #HackWithHyderabad

## 4. Demo video script (2 to 3 minutes)

Record the screen with Windows Game Bar (press Windows key + G, then the record button) or OBS. Speak slowly. Follow `DEMO.md` for the clicks.

| Time | Show | Say |
| --- | --- | --- |
| 0:00 | The app, left column | "AI code reviewers forget everything between pull requests. Hindsight PR gives each repository a Hindsight memory bank." |
| 0:15 | Load repo, Ingest bug history | "This repo already has 12 past bug fixes in memory." |
| 0:25 | PR #1 | "First review: useful findings and the usual nitpicks. The violet card is memory: this code looks like the bug fixed in a1b2c3d." |
| 0:45 | Reject three nits, Always enforce the idempotency comment | "Each click is saved to Hindsight. The enforced rule becomes a directive." |
| 1:05 | PR #2 and the Live trace tab | "Same kinds of nits, now hidden by memory, and the rule is cited. The trace shows what was recalled." |
| 1:30 | PR #3 | "A money and dates change. Hindsight recalls two old fixes and cites their commits." |
| 1:45 | Compare off vs on | "Same diff with and without memory." |
| 2:00 | Mental model and Learning curve tabs | "Hindsight wrote this team constitution from what it was taught. This curve is real review history." |
| 2:15 | Band room: @mention with a diff, reply with a verdict | "Hindsight PR also joins a Band room as a reviewer agent. The author asks, the reviewer answers with a verdict and a fix list." |
| 2:40 | Terminal: `npm run review -- --staged` printing BLOCK | "And any coding agent can run it as a gate. Code and write-up are linked below." |

## 5. Submission checklist

- [ ] Replace the Hindsight API key (the old one was visible in a screenshot): Hindsight dashboard, API Keys, create a new one, delete the old one, update `.env`.
- [ ] GitHub repo is public and `.env` is not in it.
- [ ] Demo video uploaded (YouTube unlisted or public) and the link works while logged out.
- [ ] Article published (dev.to, Medium or LinkedIn) with the video and GitHub links.
- [ ] Social post published with the video link.
- [ ] Band Desktop installed, Hindsight PR agent shown replying in a room (in the video).
- [ ] Submission form: GitHub link, video link, article link, post link, and section 1 above.
