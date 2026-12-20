// Hindsight PR as a Band agent.  npm run band
// Someone @mentions it in a Band room with a diff; it replies with a verdict, the comments and what memory did.
import { Agent, GenericAdapter, loadAgentConfigFromEnv } from '@band-ai/sdk';
import { reviewTurn } from '../lib/agent.ts';
import { createStore } from '../lib/memory.ts';
import { reviewLogged } from '../lib/run.ts';

if (!process.env.BAND_AGENT_ID || !process.env.BAND_API_KEY) {
  console.error('Missing BAND_AGENT_ID or BAND_API_KEY in .env. See docs/BAND.md, step "Register the agent".');
  process.exit(1);
}

const store = createStore();
const banks = new Set<string>();

const review = async (bankId: string, diff: string, label: string) => {
  if (!banks.has(bankId)) {
    await store.ensureBank(bankId);
    banks.add(bankId);
  }
  return reviewLogged(store, bankId, diff, true, label);
};

const agent = Agent.create({
  adapter: new GenericAdapter(reviewTurn(review, process.env.BAND_BANK ?? 'repo-ledgerly-api')),
  config: loadAgentConfigFromEnv(),
});
console.log('Hindsight PR is connecting to Band. Press Ctrl+C to stop.');
try {
  await agent.run();
} catch (err) {
  console.error(`\nCould not connect to Band: ${(err as Error).message}\nCheck BAND_AGENT_ID and BAND_API_KEY in .env (copy them again from app.band.ai/agents) and that you are online.`);
  process.exit(1);
}
