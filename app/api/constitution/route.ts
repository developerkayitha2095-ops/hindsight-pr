import { z } from 'zod';
import { BankId, handle } from '../../../lib/api.ts';
import { storeFor } from '../../../lib/server.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60; // seconds; a platform default of 10 would cut a review off

async function snapshot(bankId: string) {
  const store = await storeFor(bankId);
  const [constitution, rules] = await Promise.all([store.constitution(bankId), store.directives(bankId)]);
  return { constitution, rules, mode: store.mode };
}

export const GET = async (req: Request) =>
  handle(async () => snapshot(BankId.parse(new URL(req.url).searchParams.get('bankId'))));

/** Refresh, then return what Hindsight has right now. The page polls GET until the new text shows up. */
export const POST = async (req: Request) =>
  handle(async () => {
    const { bankId } = z.object({ bankId: BankId }).parse(await req.json());
    await (await storeFor(bankId)).refreshConstitution(bankId);
    return snapshot(bankId);
  });
