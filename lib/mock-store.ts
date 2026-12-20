import type { Constitution, Hit, MemoryStore, Rule } from './memory.ts';

type Bank = { facts: Hit[]; rules: Rule[] };

/** Offline stand-in. Word-prefix matching only; real Hindsight is far smarter. */
export class MockStore implements MemoryStore {
  readonly mode = 'mock' as const;
  private banks = new Map<string, Bank>();

  private bank(id: string): Bank {
    let b = this.banks.get(id);
    if (!b) this.banks.set(id, (b = { facts: [], rules: [] }));
    return b;
  }

  async ensureBank(bankId: string): Promise<void> {
    this.bank(bankId);
  }

  async retain(bankId: string, text: string, tags: string[] = []): Promise<void> {
    const b = this.bank(bankId);
    b.facts.push({ id: `mock-${b.facts.length + 1}`, text, type: 'experience', tags });
  }

  async recall(bankId: string, query: string, tags?: string[]): Promise<Hit[]> {
    const stems = (query.toLowerCase().match(/[a-z0-9]{4,}/g) ?? []).map((w) => w.slice(0, 5));
    return this.bank(bankId)
      .facts.filter((f) => !tags?.length || tags.some((t) => f.tags?.includes(t)))
      .map((f) => ({ f, score: stems.filter((s) => f.text.toLowerCase().includes(s)).length }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .map((x) => x.f);
  }

  async addDirective(bankId: string, name: string, content: string): Promise<void> {
    const b = this.bank(bankId);
    b.rules.push({ id: `mock-rule-${b.rules.length + 1}`, name, content });
  }

  async directives(bankId: string): Promise<Rule[]> {
    return this.bank(bankId).rules;
  }

  async constitution(bankId: string): Promise<Constitution> {
    const rules = this.bank(bankId).rules;
    if (!rules.length) return { content: null, updatedAt: null };
    return {
      content: rules.map((r, i) => `${i + 1}. ${r.content}`).join('\n'),
      updatedAt: new Date().toISOString(),
    };
  }

  async resetBank(bankId: string): Promise<void> {
    this.banks.delete(bankId);
  }

  async refreshConstitution(): Promise<void> {} // the mock constitution is always current
}
