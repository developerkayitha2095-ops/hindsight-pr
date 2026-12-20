// npm run seed [-- --force] [-- --bank <id>] [--mock]: put the demo bug history into a bank. Safe to run twice.
import { DEMO_BANK } from '../lib/demo-data.ts';
import { seedDemo } from '../lib/demo.ts';
import { createStore } from '../lib/memory.ts';

const args = process.argv.slice(2);
const bank = args.includes('--bank') ? args[args.indexOf('--bank') + 1]! : DEMO_BANK;
const store = createStore({ mock: args.includes('--mock') });
await store.ensureBank(bank);
const r = await seedDemo(store, bank, { force: args.includes('--force') });
console.log(r.skipped ? `${bank}: already seeded, nothing to do (use --force to add them again)` : `${bank}: retained ${r.retained} bug-fix commits`);
