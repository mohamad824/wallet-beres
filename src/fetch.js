// Wallet Beres — data fetching (browser + Node, same code path).
// Read-only public endpoints only: Solana public RPCs, CoinGecko keyless
// price API, GeckoTerminal keyless API (CoinGecko's DEX data). No API keys,
// no wallet connection, no signing. Requests are paced and 429s back off.

import { TOKEN_PROGRAM, TOKEN_2022_PROGRAM, normalizeTokenAccount, parseMint, isEmpty } from './logic.js';

// Live scan is best-effort. Re-tested 13 Dec 2026 with Origin
// https://mohamad824.github.io for getTokenAccountsByOwner: OnFinality
// public and Alchemy demo answered 429 (shared rate-limit), mainnet-beta,
// PublicNode and Ankr 403, dRPC paid-plan only — no keyless mainnet
// endpoint answered reliably. The least-restricted endpoints go first;
// recorded demos are the primary experience.
export const RPC_ENDPOINTS = [
  'https://solana.api.onfinality.io/public',
  'https://solana-mainnet.g.alchemy.com/v2/demo',
  'https://api.mainnet-beta.solana.com',
  'https://solana-rpc.publicnode.com',
];
const WSOL = 'So11111111111111111111111111111111111111112';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let rpcIndex = 0;
export async function rpc(method, params, { paceMs = 350 } = {}) {
  let lastErr;
  // Three full cycles through the endpoint list before giving up.
  for (let attempt = 0; attempt < RPC_ENDPOINTS.length * 3; attempt++) {
    const url = RPC_ENDPOINTS[rpcIndex % RPC_ENDPOINTS.length];
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
      });
      if (res.status === 429) {
        rpcIndex++; lastErr = new Error(`${method}: rate limited by ${url}`);
        await sleep(1200 * (attempt + 1)); continue;
      }
      if (res.status === 403) {
        // Method blocked on this endpoint (e.g. mainnet-beta's
        // getTokenAccountsByOwner) — rotate immediately, short pause.
        rpcIndex++; lastErr = new Error(`${method}: access forbidden by ${url}`);
        await sleep(300); continue;
      }
      const data = await res.json().catch(() => null);
      if (!res.ok || !data) {
        rpcIndex++; lastErr = new Error(`${method}: HTTP ${res.status} from ${url}`);
        await sleep(600 * (attempt + 1)); continue;
      }
      if (data.error) {
        // "Request blocked" (-32602) happens on some public endpoints for
        // large getTokenAccountsByOwner calls — try the next endpoint.
        lastErr = new Error(`${method}: ${data.error.message || data.error.code}`);
        rpcIndex++; await sleep(800); continue;
      }
      await sleep(paceMs);
      return { result: data.result, endpoint: url };
    } catch (e) {
      lastErr = e; rpcIndex++; await sleep(800 * (attempt + 1));
    }
  }
  throw lastErr || new Error(`${method} failed on all public RPC endpoints`);
}

async function fetchSolPrice() {
  try {
    const res = await fetch('https://api.coingecko.com/api/v3/simple/price?ids=solana&vs_currencies=usd');
    if (res.ok) {
      const data = await res.json();
      if (data?.solana?.usd) return { priceUsd: data.solana.usd, source: 'CoinGecko keyless API (simple/price)' };
    }
  } catch { /* fall through */ }
  const res = await fetch(`https://api.geckoterminal.com/api/v2/simple/networks/solana/token_price/${WSOL}`,
    { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`SOL price lookup failed (${res.status})`);
  const data = await res.json();
  const p = data?.data?.attributes?.token_prices?.[WSOL];
  if (!p) throw new Error('SOL price not returned by GeckoTerminal');
  return { priceUsd: Number(p), source: 'GeckoTerminal keyless API (wrapped SOL)' };
}

// Names, symbols and USD prices for up to 30 mints per call.
async function fetchTokenInfo(mints, onProgress) {
  const info = {};
  for (let i = 0; i < mints.length; i += 30) {
    const batch = mints.slice(i, i + 30);
    onProgress?.(`Prices and names from GeckoTerminal (${Math.min(i + 30, mints.length)}/${mints.length})…`);
    let done = false;
    for (let attempt = 0; attempt < 4 && !done; attempt++) {
      try {
        const res = await fetch(
          `https://api.geckoterminal.com/api/v2/networks/solana/tokens/multi/${batch.join(',')}`,
          { headers: { Accept: 'application/json' } });
        if (res.status === 429) { await sleep(2500 * (attempt + 1)); continue; }
        if (!res.ok) throw new Error(`GeckoTerminal ${res.status}`);
        const data = await res.json();
        for (const t of data.data || []) {
          const a = t.attributes;
          info[a.address] = {
            name: a.name ?? null, symbol: a.symbol ?? null,
            priceUsd: a.price_usd != null ? Number(a.price_usd) : null,
            coingeckoCoinId: a.coingecko_coin_id ?? null,
          };
        }
        done = true;
      } catch { await sleep(1200 * (attempt + 1)); }
    }
    await sleep(1100); // stay well inside keyless rate limits
  }
  for (const m of mints) if (!(m in info)) info[m] = { name: null, symbol: null, priceUsd: null, coingeckoCoinId: null };
  return info;
}

const b64ToBytes = (b64) =>
  typeof Buffer !== 'undefined'
    ? new Uint8Array(Buffer.from(b64, 'base64'))
    : Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

// Full read-only scan of one wallet. Returns a snapshot-shaped object that
// the UI renders directly and that scripts/fetch-snapshot.mjs records to disk.
export async function fetchWalletReport(address, { onProgress, label = null } = {}) {
  const capturedAt = new Date().toISOString();
  const endpointsUsed = new Set();

  onProgress?.('Reading SOL balance from public RPC…');
  const bal = await rpc('getBalance', [address]);
  endpointsUsed.add(bal.endpoint);
  const rentRef = await rpc('getMinimumBalanceForRentExemption', [165]);
  endpointsUsed.add(rentRef.endpoint);

  const accounts = [];
  for (const [programId, name] of [[TOKEN_PROGRAM, 'SPL Token'], [TOKEN_2022_PROGRAM, 'Token-2022']]) {
    onProgress?.(`Listing ${name} accounts…`);
    const { result, endpoint } = await rpc('getTokenAccountsByOwner',
      [address, { programId }, { encoding: 'jsonParsed' }]);
    endpointsUsed.add(endpoint);
    for (const entry of result?.value || []) {
      const a = normalizeTokenAccount(entry, programId);
      if (a) accounts.push(a);
    }
  }

  // Mint details (authorities + Token-2022 extensions) for every mint the
  // wallet actually holds or has delegated — capped to keep public-RPC
  // usage polite; the cap is reported, not hidden.
  const interesting = [...new Set(accounts.filter((a) => !isEmpty(a) || a.delegate).map((a) => a.mint))];
  const MINT_CAP = 200;
  const mintsToFetch = interesting.slice(0, MINT_CAP);
  const mints = {};
  for (let i = 0; i < mintsToFetch.length; i += 100) {
    onProgress?.(`Reading mint details (${Math.min(i + 100, mintsToFetch.length)}/${mintsToFetch.length})…`);
    const batch = mintsToFetch.slice(i, i + 100);
    const { result, endpoint } = await rpc('getMultipleAccounts', [batch, { encoding: 'base64' }]);
    endpointsUsed.add(endpoint);
    batch.forEach((mint, j) => {
      const acc = result?.value?.[j];
      if (!acc) { mints[mint] = null; return; }
      const parsed = parseMint(b64ToBytes(acc.data[0]));
      mints[mint] = parsed ? { ...parsed, ownerProgram: acc.owner } : null;
    });
  }

  onProgress?.('Fetching SOL price from CoinGecko…');
  const sol = await fetchSolPrice();
  const tokenInfo = await fetchTokenInfo(mintsToFetch, onProgress);
  // On-chain TokenMetadata name/symbol fills gaps GeckoTerminal doesn't know.
  for (const mint of mintsToFetch) {
    const meta = mints[mint]?.metadata;
    if (meta && !tokenInfo[mint].symbol) {
      tokenInfo[mint].name = tokenInfo[mint].name || meta.name;
      tokenInfo[mint].symbol = meta.symbol;
      tokenInfo[mint].nameSource = 'on-chain TokenMetadata extension';
    }
  }
  const prices = {};
  for (const mint of mintsToFetch) prices[mint] = tokenInfo[mint].priceUsd;

  return {
    provenance: {
      wallet: address,
      label,
      capturedAt,
      mode: 'live',
      rpcEndpointsUsed: [...endpointsUsed],
      sources: [
        'Solana public RPC: getBalance, getTokenAccountsByOwner (jsonParsed), getMultipleAccounts, getMinimumBalanceForRentExemption',
        `${sol.source}: SOL/USD`,
        'GeckoTerminal keyless API (tokens/multi): token names, symbols, USD prices',
      ],
      mintsChecked: mintsToFetch.length,
      mintsSkippedByCap: Math.max(0, interesting.length - MINT_CAP),
    },
    solBalanceLamports: bal.result.value,
    rentExemptLamports165: rentRef.result,
    solPriceUsd: sol.priceUsd,
    solPriceSource: sol.source,
    accounts,
    mints,
    tokenInfo,
    prices,
  };
}
