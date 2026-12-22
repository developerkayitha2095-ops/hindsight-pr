# Put Hindsight PR online

Goal: open the app from any computer or phone with a web address, no install. The memory lives in Hindsight Cloud, so the website and your laptop share one memory per repository.

Pick one host. Vercel is the easiest for a Next.js app. Render is the alternative at the end.

## Before you start: set a password

The site spends your Groq and Hindsight quota and can delete a memory bank (Reset memory). Anyone with the address could use it, so the site asks for a password when `APP_PASSWORD` is set. Pick a long one and do not reuse another password. Type any user name when the browser asks.

## Option A: Vercel (free Hobby plan, no credit card)

1. Go to https://vercel.com/signup and choose **Continue with GitHub**. Choose the free Hobby plan.
2. Click **Add New...**, then **Project**. Install Vercel for GitHub if asked and allow the `hindsight-pr` repository.
3. Click **Import** next to `hindsight-pr`. Vercel detects Next.js. Leave the build settings as they are.
4. Open **Environment Variables** and add these (names exactly as written):

| Name | Value |
| --- | --- |
| `HINDSIGHT_API_URL` | `https://api.hindsight.ai` |
| `HINDSIGHT_API_KEY` | your Hindsight key (`hsk_...`) |
| `GROQ_API_KEY` | your Groq key (`gsk_...`) |
| `APP_PASSWORD` | the password you chose |
| `AGENT_API_KEY` | optional: a long random text, only if another agent or a CI job will call `/api/agent/review` |

5. Click **Deploy** and wait 1 to 3 minutes. Vercel shows an address like `https://hindsight-pr-xxxx.vercel.app`.
6. Open it, type any user name and your `APP_PASSWORD`.

Never put these keys in GitHub. They belong only in Vercel's settings and your laptop's `.env`.

To update later: change files on GitHub and click **Commit changes**. Vercel redeploys on its own.

What to know:

- Vercel's server programs can only write temporary files, and each copy of the server has its own. So the review timeline and the Learning curve can show only part of your history, or start again from zero after the site has been idle. The memory itself is in Hindsight and is never lost.
- The Band agent (`npm run band`) is a program that must keep running. It does not run on Vercel. Keep running it on your laptop.

## Option B: Render (free web service)

1. Sign up at https://render.com with GitHub. Click **New +**, then **Web Service**, and pick `hindsight-pr`.
2. Build Command `npm install && npm run build`, Start Command `npm start`, Instance Type **Free**.
3. Add the same environment variables as in the table above, plus `NODE_VERSION` = `24`.
4. Free Render services sleep after 15 minutes without visitors (the next visit takes about a minute) and their disk is wiped when they sleep, so the timeline resets there too.

## Call it from another agent or a CI job

```bash
curl -X POST https://YOUR-ADDRESS/api/agent/review \
  -H "x-api-key: YOUR_AGENT_API_KEY" -H "content-type: application/json" \
  -d '{"bankId":"repo-ledgerly-api","diff":"diff --git a/src/a.ts b/src/a.ts\n..."}'
```

It returns `{verdict, findings, fixInstructions, memoryTrace}`. Without `AGENT_API_KEY` set on the host, only the browser password opens the site, so agents get a 401.

## If something goes wrong

| What you see | What to do |
| --- | --- |
| Build fails | Open the build log, copy the last red lines and send them to Claude. |
| Page asks for a password again and again | The user name can be anything. Check the password has no space at the start or end in the host's settings. |
| "HINDSIGHT_API_KEY is missing" | Add it under Environment Variables, then redeploy. |
| Timeline shows 0 reviews | Expected on a free host after idle time. Run a review and it starts again. |
| A review stops with a timeout | Run it again. Groq can be slow when its free quota is nearly used. |
