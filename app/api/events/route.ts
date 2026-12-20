import { BankId, handle } from '../../../lib/api.ts';
import { readEvents } from '../../../lib/events.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = async (req: Request) =>
  handle(async () => ({
    events: await readEvents(BankId.parse(new URL(req.url).searchParams.get('bankId'))),
    // Same rule as createStore(): real Hindsight unless HINDSIGHT_MOCK=1.
    mode: process.env.HINDSIGHT_MOCK === '1' ? 'mock' : 'real',
  }));
