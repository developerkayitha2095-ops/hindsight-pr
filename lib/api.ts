import { NextResponse } from 'next/server';
import { z } from 'zod';

export const BankId = z.string().regex(/^[a-z0-9][a-z0-9-]{1,62}$/, 'Use 2 to 63 lowercase letters, digits or dashes, like repo-ledgerly-api.');

const DiffBody = z.object({
  bankId: BankId,
  diff: z.string().min(1, 'Paste a diff first.').max(200_000, 'That diff is too large. Keep it under 200,000 characters.'),
  /** Shown on the learning curve, like "PR #2". */
  label: z.string().max(40).nullish(),
});
export const ReviewBody = DiffBody.extend({ memory: z.boolean() });
export const CompareBody = DiffBody;
/** For other agents: memory is on unless they say otherwise. */
export const AgentBody = DiffBody.extend({ memory: z.boolean().default(true) });
export const DemoBody = z.object({ bankId: BankId, action: z.enum(['load', 'seed', 'reset']) });

export const FeedbackBody = z.object({
  bankId: BankId,
  decision: z.enum(['accept', 'reject', 'enforce']),
  file: z.string().max(300),
  line: z.number().int(),
  title: z.string().min(1).max(300),
  body: z.string().max(2000),
  category: z.string().max(80),
  suggestedFix: z.string().max(2000).nullable(),
  reason: z.string().max(500).nullable(),
});

/** Input the user can fix; becomes a 400 instead of a 500. */
export class BadInput extends Error {}

/** Same error shape for every route: { error: "plain sentence" } with a 400 for bad input and 500 for the rest. */
export async function handle(fn: () => Promise<unknown>) {
  try {
    return NextResponse.json(await fn());
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: err.issues.map((i) => (i.path.length ? `${i.path.join('.')}: ${i.message}` : i.message)).join(' ') }, { status: 400 });
    }
    if (err instanceof BadInput) return NextResponse.json({ error: err.message }, { status: 400 });
    return NextResponse.json({ error: (err as Error).message || 'Something went wrong.' }, { status: 500 });
  }
}
