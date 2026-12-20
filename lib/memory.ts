import { HindsightStore } from './hindsight-store.ts';
import { MockStore } from './mock-store.ts';

export type Hit = { id: string; text: string; type?: string | null; tags?: string[] | null };
export type Rule = { id: string; name: string; content: string };
export type Constitution = { content: string | null; updatedAt: string | null };

/** The only thing the rest of the app talks to. Real Hindsight or an in-memory fake. */
export interface MemoryStore {
  readonly mode: 'real' | 'mock';
  /** One bank per repo. Safe to call repeatedly. */
  ensureBank(bankId: string): Promise<void>;
  /** Store a decision or bug-fix as memory. Tags like ['feedback','rejected','category:logging']. */
  retain(bankId: string, text: string, tags?: string[]): Promise<void>;
  recall(bankId: string, query: string, tags?: string[]): Promise<Hit[]>;
  /** "Always Enforce": a directive Hindsight injects into every reflect. */
  addDirective(bankId: string, name: string, content: string): Promise<void>;
  directives(bankId: string): Promise<Rule[]>;
  /** The reflected "Team Coding Constitution". Creates the mental model on first call. */
  constitution(bankId: string): Promise<Constitution>;
  /** Delete the bank and everything in it. The next ensureBank starts empty. */
  resetBank(bankId: string): Promise<void>;
  /** Ask Hindsight to rebuild the constitution from current memory. Content updates in the background. */
  refreshConstitution(bankId: string): Promise<void>;
}

const DEFAULT_URL = 'https://api.hindsight.ai';

/** Real Hindsight unless mock is asked for. Never falls back to mock silently. */
export function createStore(opts: { mock?: boolean } = {}): MemoryStore {
  if (opts.mock || process.env.HINDSIGHT_MOCK === '1') return new MockStore();
  const apiKey = process.env.HINDSIGHT_API_KEY;
  if (!apiKey) {
    throw new Error('HINDSIGHT_API_KEY is missing. Put it in .env, or run with --mock.');
  }
  return new HindsightStore(process.env.HINDSIGHT_API_URL || DEFAULT_URL, apiKey);
}
