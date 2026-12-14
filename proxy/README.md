# Wallet Beres RPC proxy

Why: no keyless public Solana mainnet RPC answers `getTokenAccountsByOwner`
reliably from a browser (re-tested 13 Dec 2026 — 403/429 across ~20
endpoints). This tiny Cloudflare Worker forwards only Wallet Beres' four
read-only methods, only from `https://mohamad824.github.io`, to an upstream
RPC with a free-tier API key kept in a Worker secret. The key never reaches
the browser or this repo.

## Deploy (free tiers, no card)

1. Free RPC key — pick one:
   - Helius: https://dashboard.helius.dev (free plan, mainnet RPC URL)
   - Alchemy: https://dashboard.alchemy.com (free plan, Solana mainnet app)
2. Cloudflare account (free): https://dash.cloudflare.com/sign-up
3. From this folder:
   ```
   npx wrangler login
   npx wrangler deploy
   npx wrangler secret put RPC_URL   # paste the upstream RPC URL with key
   ```
4. The deploy prints `https://wallet-beres-rpc.<subdomain>.workers.dev`.
   Put that URL first in `RPC_ENDPOINTS` in `../src/fetch.js`, keep the
   public endpoints as fallback, run tests, push, verify Pages, then verify
   a live scan in a real browser before claiming it works.
5. Update the best-effort wording in the UI/README and the Consumer
   submission limitation sentence only after that visual verification passes.

## Limits

- Cloudflare Workers free tier: 100k requests/day — far above demo traffic.
- Upstream free tier rate limits still apply; the client already paces
  requests and rotates on 429/403.
- Origin check is a courtesy lock, not authentication; the method allowlist
  and no-batch rule are the real guardrails. Read-only methods only — this
  proxy can never sign or send a transaction.
