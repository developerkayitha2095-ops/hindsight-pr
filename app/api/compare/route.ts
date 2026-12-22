import { CompareBody, handle } from '../../../lib/api.ts';
import { reviewAndLog } from '../../../lib/server.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60; // seconds; a platform default of 10 would cut a review off

/** The same diff twice, without and then with memory. One after the other: Groq's free tier allows about 8K tokens a minute. */
export const POST = async (req: Request) =>
  handle(async () => {
    const { bankId, diff, label } = CompareBody.parse(await req.json());
    const off = await reviewAndLog(bankId, diff, false, label, true);
    const on = await reviewAndLog(bankId, diff, true, label, true);
    return { files: on.files, off: off.result, on: on.result };
  });
