// Password gate for a public deployment. With APP_PASSWORD unset (local use) every request passes.
// shortcut: one shared password over HTTP Basic, plain string compare; use real accounts before sharing the site widely.
export function gateAllows(req: Request, env: Record<string, string | undefined> = process.env): boolean {
  const password = env.APP_PASSWORD;
  if (!password) return true;

  // Other agents and CI call /api/agent/review with their own key instead of the browser password.
  const agentKey = env.AGENT_API_KEY;
  if (agentKey && new URL(req.url).pathname.startsWith('/api/agent/') && req.headers.get('x-api-key') === agentKey) return true;

  try {
    const [, encoded = ''] = (req.headers.get('authorization') ?? '').split(' ');
    // Basic auth sends "user:password"; any user name is accepted.
    return atob(encoded).split(':').slice(1).join(':') === password;
  } catch {
    return false; // not valid base64
  }
}
