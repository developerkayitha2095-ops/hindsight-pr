import { NextResponse } from 'next/server';
import { AgentBody, BadInput, handle } from '../../../../lib/api.ts';
import { agentResult } from '../../../../lib/agent.ts';
import { reviewAndLog } from '../../../../lib/server.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60; // seconds; a platform default of 10 would cut a review off

// For other agents (a coding agent, a CI job): send a diff, get a verdict, fix instructions and the memory trace.
export const POST = async (req: Request) => {
  // shortcut: plain string compare of one shared key, fine on localhost; use a real secret store before exposing this.
  const key = process.env.AGENT_API_KEY;
  if (key && req.headers.get('x-api-key') !== key) return NextResponse.json({ error: 'Missing or wrong x-api-key header.' }, { status: 401 });
  return handle(async () => {
    const { bankId, diff, memory, label } = AgentBody.parse(await req.json().catch(() => { throw new BadInput('Send a JSON body like {"bankId":"repo-ledgerly-api","diff":"..."}.'); }));
    return agentResult((await reviewAndLog(bankId, diff, memory, label ?? 'Agent API')).result);
  });
};
