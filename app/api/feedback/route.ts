import { FeedbackBody, handle } from '../../../lib/api.ts';
import { logEvent } from '../../../lib/events.ts';
import { storeFor } from '../../../lib/server.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60; // seconds; a platform default of 10 would cut a review off

export const POST = async (req: Request) =>
  handle(async () => {
    const f = FeedbackBody.parse(await req.json());
    const store = await storeFor(f.bankId);
    const why = f.reason ? ` Reason: ${f.reason}` : '';
    const tags = ['feedback', f.decision === 'reject' ? 'rejected' : f.decision === 'accept' ? 'accepted' : 'enforced', `category:${f.category}`];

    // Wording matters: lib/review.ts classifies recalled memories by tags first, then by these words.
    if (f.decision === 'reject') {
      await store.retain(f.bankId, `Rejected as noise: "${f.title}" (category: ${f.category}). The team does not want this kind of review comment.${why}`, tags);
    } else if (f.decision === 'accept') {
      await store.retain(f.bankId, `Accepted review comment: "${f.title}" (category: ${f.category}). The team found this useful.${why}`, tags);
    } else {
      const rule = f.suggestedFix ? `${f.title}. ${f.suggestedFix}` : `${f.title}. ${f.body}`;
      await Promise.all([
        store.retain(f.bankId, `Always enforce: ${rule}${why}`, tags),
        store.addDirective(f.bankId, f.title.slice(0, 80), rule + why),
      ]);
    }
    await logEvent(f.bankId, {
      type: 'feedback',
      at: new Date().toISOString(),
      decision: f.decision,
      title: f.title,
      category: f.category,
      reason: f.reason,
    });
    return { ok: true };
  });
