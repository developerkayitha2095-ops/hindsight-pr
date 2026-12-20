import { HindsightClient, HindsightError } from '@vectorize-io/hindsight-client';
import type { Constitution, Hit, MemoryStore, Rule } from './memory.ts';

const MODEL_ID = 'team-constitution';
const MODEL_NAME = 'Team Coding Constitution';
const MODEL_QUERY =
  "What are this team's code review standards? Cover which review comments they accept, " +
  'which they reject as noise, which rules are always enforced, and which bug patterns keep coming back. ' +
  'Write them as a short numbered list of engineering rules.';

export class HindsightStore implements MemoryStore {
  readonly mode = 'real' as const;
  private client: HindsightClient;

  constructor(baseUrl: string, apiKey: string) {
    this.client = new HindsightClient({ baseUrl, apiKey });
  }

  async ensureBank(bankId: string): Promise<void> {
    // createBank is create-or-update, so calling it every time is fine.
    await this.client.createBank(bankId, {
      reflectMission:
        "Learn this team's code-review preferences, architectural conventions and recurring bug patterns.",
      retainMission:
        'Extract code-review decisions (accepted, rejected as noise, always enforced), team conventions, and past bug causes with the files and commits involved.',
    });
  }

  async retain(bankId: string, text: string, tags: string[] = []): Promise<void> {
    await this.client.retain(bankId, text, { tags });
  }

  async recall(bankId: string, query: string, tags?: string[]): Promise<Hit[]> {
    const res = await this.client.recall(
      bankId,
      query,
      tags?.length ? { tags, tagsMatch: 'any_strict' } : {},
    );
    return res.results.map((r) => ({ id: r.id, text: r.text, type: r.type, tags: r.tags }));
  }

  async addDirective(bankId: string, name: string, content: string): Promise<void> {
    await this.client.createDirective(bankId, name, content, { priority: 10 });
  }

  async directives(bankId: string): Promise<Rule[]> {
    const res = await this.client.listDirectives(bankId);
    return res.items.map((d) => ({ id: d.id, name: d.name, content: d.content }));
  }

  async constitution(bankId: string): Promise<Constitution> {
    try {
      const m = await this.client.getMentalModel(bankId, MODEL_ID, { detail: 'content' });
      return { content: m.content ?? null, updatedAt: m.last_refreshed_at ?? null };
    } catch (err) {
      if (!(err instanceof HindsightError) || err.statusCode !== 404) throw err;
    }
    await this.createModel(bankId);
    return { content: null, updatedAt: null };
  }

  async resetBank(bankId: string): Promise<void> {
    try {
      await this.client.deleteBank(bankId);
    } catch (err) {
      if (!(err instanceof HindsightError) || err.statusCode !== 404) throw err; // already gone is fine
    }
  }

  async refreshConstitution(bankId: string): Promise<void> {
    try {
      await this.client.refreshMentalModel(bankId, MODEL_ID);
    } catch (err) {
      if (!(err instanceof HindsightError) || err.statusCode !== 404) throw err;
      await this.createModel(bankId); // creating it already starts a build
    }
  }

  // Hindsight fills the model in the background, so content is empty for a little while.
  private createModel(bankId: string) {
    return this.client.createMentalModel(bankId, MODEL_NAME, MODEL_QUERY, {
      id: MODEL_ID,
      trigger: { refreshAfterConsolidation: true },
    });
  }
}
