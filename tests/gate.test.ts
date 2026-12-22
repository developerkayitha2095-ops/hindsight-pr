// lib/gate.ts: open locally, locked when APP_PASSWORD is set.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gateAllows } from '../lib/gate.ts';

const basic = (user: string, pw: string) => ({ authorization: `Basic ${btoa(`${user}:${pw}`)}` });
const ask = (env: Record<string, string>, path = '/', headers: Record<string, string> = {}) =>
  gateAllows(new Request(`http://localhost${path}`, { headers }), env);

test('no APP_PASSWORD: everything is open', () => {
  assert.equal(ask({}), true);
  assert.equal(ask({ APP_PASSWORD: '' }, '/api/demo'), true);
});

test('APP_PASSWORD set: no, wrong or garbled credentials are refused', () => {
  const env = { APP_PASSWORD: 'open sesame' };
  for (const headers of [{}, basic('me', 'wrong'), { authorization: 'Basic %%%' }, { authorization: 'Bearer x' }]) {
    assert.equal(ask(env, '/', headers), false);
  }
});

test('APP_PASSWORD set: right password passes, any user name, colons in the password are fine', () => {
  const env = { APP_PASSWORD: 'a:b c' };
  assert.equal(ask(env, '/', basic('me', 'a:b c')), true);
  assert.equal(ask(env, '/api/review', basic('', 'a:b c')), true);
});

test('agent key opens only /api/agent/, and only when it matches', () => {
  const env = { APP_PASSWORD: 'pw', AGENT_API_KEY: 'k1' };
  assert.equal(ask(env, '/api/agent/review', { 'x-api-key': 'k1' }), true);
  assert.equal(ask(env, '/api/agent/review', { 'x-api-key': 'nope' }), false);
  assert.equal(ask(env, '/api/demo', { 'x-api-key': 'k1' }), false);
  assert.equal(ask({ APP_PASSWORD: 'pw' }, '/api/agent/review', { 'x-api-key': '' }), false);
});
