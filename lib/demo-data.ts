// The made-up repository used by the demo. Pure data, so the browser can import it too.

export type BugFix = { sha: string; date: string; file: string; summary: string; cause: string; fix: string };

/** Twelve past bug-fix commits of "ledgerly-api", a fictional payments and ledger service. */
export const BUG_FIXES: BugFix[] = [
  { sha: 'a1b2c3d', date: '2025-03-02', file: 'src/webhooks/payments.ts', summary: 'A retried Stripe webhook credited a customer twice', cause: 'the webhook handler was not idempotent and did not dedupe on the event id', fix: 'store processed event ids and skip repeats' },
  { sha: '4e9f0a2', date: '2025-03-19', file: 'src/customers/search.ts', summary: 'SQL injection in the customer search endpoint', cause: 'the query was built by concatenating the search text into the SQL string', fix: 'use parameterized queries everywhere' },
  { sha: '7c3d815', date: '2025-04-08', file: 'src/ledger/fees.ts', summary: 'Fee totals drifted by a few cents on large statements', cause: 'money was handled as floating point dollars, so rounding errors piled up', fix: 'keep money as integer cents and round once at the end' },
  { sha: 'b02e6f9', date: '2025-04-25', file: 'src/ledger/credit.ts', summary: 'Some credits were silently lost', cause: 'a missing await on ledger.credit let the request finish before the write, and failures became unhandled rejections', fix: 'await every ledger call and handle its errors' },
  { sha: '91ad4c7', date: '2025-05-14', file: 'src/webhooks/payments.ts', summary: 'Forged webhook events were accepted', cause: 'the provider signature header was never verified', fix: 'verify the signature on the raw request body before parsing' },
  { sha: 'd5f7e30', date: '2025-06-03', file: 'src/ledger/transfer.ts', summary: 'Two simultaneous transfers overdrew an account', cause: 'the balance was read and then written without a transaction or row lock', fix: 'wrap read and write in one transaction with SELECT FOR UPDATE' },
  { sha: '3a68b1e', date: '2025-06-21', file: 'src/providers/client.ts', summary: 'The payment provider rate-limited and then banned our IP', cause: 'a retry loop had no backoff and hammered the provider on every failure', fix: 'exponential backoff with jitter and a retry cap' },
  { sha: 'f4c20d8', date: '2025-07-09', file: 'src/webhooks/payments.ts', summary: 'Customer card and email details appeared in application logs', cause: 'whole request bodies were logged for debugging', fix: 'log only ids and event types, never request bodies' },
  { sha: '62e9a7b', date: '2025-07-30', file: 'src/reports/statement.ts', summary: 'Monthly statements included transactions from the wrong day', cause: 'the cutoff used the server local time instead of UTC', fix: 'compute all cutoffs in UTC' },
  { sha: '08b5c3f', date: '2025-08-18', file: 'src/reports/export.ts', summary: 'Paged exports skipped and repeated rows', cause: 'OFFSET pagination shifted whenever new rows were inserted during the export', fix: 'use cursor (keyset) pagination ordered by id' },
  { sha: 'c7d1e94', date: '2025-09-05', file: 'src/admin/export.ts', summary: 'The admin export crashed the server with an out-of-memory error', cause: 'the query had no LIMIT and loaded the whole table into memory', fix: 'stream rows in batches' },
  { sha: '5f3a2b6', date: '2025-09-27', file: 'src/ledger/balance.ts', summary: 'Balances were wrong for customers with two currencies', cause: 'amounts in different currencies were added together', fix: 'group by currency and never sum across currencies' },
];

/** What goes into Hindsight for one commit. The wording is what lib/review.ts relies on to recognise a past bug. */
export const bugText = (b: BugFix) =>
  `Bug fix ${b.sha} (${b.date}, ${b.file}): ${b.summary}. Root cause: ${b.cause}. Fix: ${b.fix}.`;

export const DEMO_BANK = 'repo-ledgerly-api';

/** Three pull requests to run in order. Each file is in fixtures/. */
export const DEMO_PRS = [
  { n: 1, name: 'pr1', title: 'Add refund webhook handler', hint: 'Noisy first review. Reject the nits, enforce the idempotency rule.' },
  { n: 2, name: 'pr2', title: 'Add dispute webhook handler', hint: 'The nits you rejected stay hidden and the rule is applied.' },
  { n: 3, name: 'pr3', title: 'Add monthly statement report', hint: 'Resembles two old bug fixes, so memory cites their commits.' },
] as const;

export const SAMPLE_NAMES = ['sample', ...DEMO_PRS.map((p) => p.name)] as const;
