// RPC fallback: 403 (method blocked) and 429 (rate limited) rotate to the
// next public endpoint instead of failing the live scan.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rpc, RPC_ENDPOINTS } from '../src/fetch.js';

test('rpc rotates past 403 and 429 to a working endpoint', async () => {
  const seen = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (url) => {
    seen.push(url);
    if (seen.length === 1) return { status: 403, ok: false, json: async () => ({}) };
    if (seen.length === 2) return { status: 429, ok: false, json: async () => ({}) };
    return { status: 200, ok: true, json: async () => ({ jsonrpc: '2.0', id: 1, result: { value: [] } }) };
  };
  try {
    const { result, endpoint } = await rpc('getTokenAccountsByOwner', ['x'], { paceMs: 0 });
    assert.deepEqual(result, { value: [] });
    assert.equal(seen.length, 3);
    assert.equal(endpoint, seen[2]);
    assert.ok(RPC_ENDPOINTS.includes(endpoint));
  } finally {
    globalThis.fetch = original;
  }
});

test('rpc endpoint list leads with CORS-open endpoints, restricted ones last', () => {
  assert.ok(RPC_ENDPOINTS.length >= 4);
  assert.ok(!RPC_ENDPOINTS[0].includes('mainnet-beta'));
  assert.ok(!RPC_ENDPOINTS[0].includes('publicnode'));
});
