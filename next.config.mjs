/** @type {import('next').NextConfig} */
// Pin the project root: a stray package-lock.json higher up (like in the home folder) makes Next.js warn.
export default {
  outputFileTracingRoot: import.meta.dirname,
  // Keep the SDKs out of the bundle; they run on the server only.
  serverExternalPackages: ['@vectorize-io/hindsight-client', 'openai'],
};
