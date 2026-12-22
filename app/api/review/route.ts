import { handle, ReviewBody } from '../../../lib/api.ts';
import { reviewAndLog } from '../../../lib/server.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60; // seconds; a platform default of 10 would cut a review off

export const POST = async (req: Request) =>
  handle(async () => {
    const { bankId, diff, memory, label } = ReviewBody.parse(await req.json());
    return reviewAndLog(bankId, diff, memory, label);
  });
