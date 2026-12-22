import { NextResponse, type NextRequest } from 'next/server';
import { gateAllows } from './lib/gate.ts';

export function middleware(req: NextRequest) {
  if (gateAllows(req)) return NextResponse.next();
  return new NextResponse('Password required.', { status: 401, headers: { 'WWW-Authenticate': 'Basic realm="Hindsight PR"' } });
}
