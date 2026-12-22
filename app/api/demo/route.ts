import { DemoBody, handle, BadInput } from '../../../lib/api.ts';
import { seedDemo } from '../../../lib/demo.ts';
import { clearEvents, readEvents } from '../../../lib/events.ts';
import { forgetBank, storeFor } from '../../../lib/server.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60; // seconds; a platform default of 10 would cut a review off

export const POST = async (req: Request) =>
  handle(async () => {
    const { bankId, action } = DemoBody.parse(await req.json());
    const store = await storeFor(bankId);
    if (action === 'seed') return seedDemo(store, bankId);
    if (action === 'reset') {
      // Only banks this app made (repo-*), so a stray request cannot delete something else in the same Hindsight account.
      if (!bankId.startsWith('repo-')) throw new BadInput('Only repository banks (repo-...) can be reset.');
      await store.resetBank(bankId);
      forgetBank(bankId);
      await clearEvents(bankId);
      return { ok: true };
    }
    return { ok: true, seeded: (await readEvents(bankId)).some((e) => e.type === 'seed') };
  });
