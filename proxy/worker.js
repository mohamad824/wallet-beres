// Wallet Beres RPC proxy — Cloudflare Worker (free tier).
// Forwards ONLY the read-only methods Wallet Beres uses, only from the
// project's own origin, to an upstream RPC whose URL (with API key) lives
// in the Worker secret RPC_URL — never in the browser, never in this repo.
//
// Deploy: see proxy/README.md. Set the secret with:
//   npx wrangler secret put RPC_URL

const ALLOWED_ORIGIN = 'https://mohamad824.github.io';
const ALLOWED_METHODS = new Set([
  'getBalance',
  'getMinimumBalanceForRentExemption',
  'getTokenAccountsByOwner',
  'getMultipleAccounts',
]);
const MAX_BODY_BYTES = 64 * 1024;

function corsHeaders(origin) {
  return {
    'Access-Control-Allow-Origin': origin === ALLOWED_ORIGIN ? origin : ALLOWED_ORIGIN,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function json(body, status, origin) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...corsHeaders(origin) },
  });
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
    }
    if (request.method !== 'POST') {
      return json({ error: 'POST only' }, 405, origin);
    }
    if (origin !== ALLOWED_ORIGIN) {
      return json({ error: 'origin not allowed' }, 403, origin);
    }
    if (!env.RPC_URL) {
      return json({ error: 'proxy not configured' }, 500, origin);
    }

    const text = await request.text();
    if (text.length > MAX_BODY_BYTES) {
      return json({ error: 'request too large' }, 413, origin);
    }
    let payload;
    try {
      payload = JSON.parse(text);
    } catch {
      return json({ error: 'invalid JSON' }, 400, origin);
    }
    // Single calls only — no batches, so the allowlist cannot be bypassed
    // by hiding a method inside an array.
    if (Array.isArray(payload) || !ALLOWED_METHODS.has(payload?.method)) {
      return json(
        { jsonrpc: '2.0', id: payload?.id ?? null, error: { code: -32601, message: 'method not allowed' } },
        200,
        origin,
      );
    }

    const upstream = await fetch(env.RPC_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: text,
    });
    const body = await upstream.text();
    return new Response(body, {
      status: upstream.status,
      headers: { 'Content-Type': 'application/json', ...corsHeaders(origin) },
    });
  },
};
