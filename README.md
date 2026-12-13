# Wallet Beres ✓

**Your Solana wallet is probably holding money you forgot about.**

Every token you ever received opened a token account with a small SOL deposit
locked inside it. Approvals you granted once may still be active. Some tokens
you hold let their issuer freeze, pause, tax, or even move your balance.
Wallet Beres explores recorded Solana wallet scans **read-only** (live scan
is best-effort via public RPC — see Limitations) and explains all of it in
plain language — then tells you, in order, what to do about it.

“*Beres*” is Indonesian for “sorted / taken care of”.

**Live demo:** https://mohamad824.github.io/wallet-beres/
(deep links: `?demo=2` for the empty-account-heavy wallet,
`?wallet=<address>` for a best-effort live scan of an address)

![Wallet Beres dashboard — recorded snapshot of a real public trader wallet](docs/dashboard.png)

## What it checks

1. **Reclaimable rent** — zero-balance token accounts (classic SPL Token and
   Token-2022) and the actual lamports locked in each, summed exactly, with a
   USD value and an interactive close-accounts simulation (gross, estimated
   base fees, net). Wrapped-SOL accounts are excluded — their lamports *are*
   the balance.
2. **Active approvals (delegates)** — any token account where another address
   still has permission to move tokens, how much it can move, and whether
   that covers your whole balance.
3. **Issuer powers** — mint/freeze authorities plus Token-2022 extensions
   parsed from the mint account bytes in your browser: permanent delegate,
   transfer hook, default-account-state-frozen, non-transferable, pausable,
   transfer fee, scaled UI amount, mint close authority. Wording is neutral:
   regulated tokenized stocks use these powers deliberately — the point is
   that holders should *know*.
4. **Dust & concentration** — every holding valued in USD, dust (< $1)
   flagged, share of priced holdings shown. Tokens with no market are
   labelled **“no price found”**, never silently counted as $0.
5. **An ordered action list** — risk first, then money — each with a preview
   of what changes if you act, and safe step-by-step instructions for doing
   it inside your own wallet app.

## Real demo wallets (recorded, labelled)

The page ships with snapshots of two real public wallets, found by sampling
fee payers of recent Jupiter aggregator transactions on 2026-12-13 and
scanning them read-only. Provenance (address, capture time, sources) is
stored in [`data/demo-snapshots.json`](data/demo-snapshots.json) and shown in
the UI as **RECORDED**; live scans are labelled **LIVE**.

- **Demo A — busy trader** `BM9d71U6CR68sMz2GxTgUDFFcVjeE45qddoDZbXCHfKt`
  (captured 2026-12-13 08:26 UTC, SOL $57.98): 58 token accounts, 16 empty
  with **0.012136 SOL (≈ $0.70)** reclaimable, 42 holdings worth $491.20
  priced, 9 dust holdings ($0.37 total), 0 active delegates, and **8 held
  tokens with high issuer powers** (permanent delegate + transfer hook on
  tokenized-stock mints such as TTWO/SPCX/NVDAx, transfer hook on PUMP).
- **Demo B — empty-account-heavy** `ALkZZ11ajpvXfPKxgAizZv5cJt5Fq29zYLrsfFeshMSi`
  (captured 2026-12-13 08:26 UTC): SOL balance just 0.0041 SOL, but **93 of
  96 token accounts are empty with 0.084207 SOL (≈ $4.88) locked inside** —
  twenty times the wallet's SOL balance — plus 2 dust holdings and one token
  (BUNK) making up 97.9% of priced holdings.

![Demo B — 93 empty accounts](docs/dashboard-demo-b.png)

## Role of CoinGecko data

- **SOL/USD** comes from the CoinGecko keyless API
  (`api.coingecko.com/api/v3/simple/price`), with GeckoTerminal as fallback.
- **Token names, symbols and USD prices** come from the GeckoTerminal
  keyless API (`tokens/multi`, up to 30 mints per call) — CoinGecko's DEX
  data. Where GeckoTerminal has no name, the on-chain TokenMetadata
  extension fills the gap and is labelled as the source.
- Every figure in the UI carries its source and capture timestamp. No API
  key is used anywhere.

## How Solana is used

- Public RPC only (OnFinality public and Alchemy demo first, then
  `api.mainnet-beta.solana.com` and `solana-rpc.publicnode.com`), paced with
  backoff on HTTP 403/429:
  `getBalance`, `getTokenAccountsByOwner` (jsonParsed, both token programs),
  `getMultipleAccounts` for mint bytes, `getMinimumBalanceForRentExemption`
  as a reference figure.
- Token-2022 mint extensions are parsed from raw account bytes (base mint
  layout + account-type byte at 165 + TLV from 166) — no SDK, no indexer.
- **Read-only by construction:** no wallet connection, no signing, no
  transaction building, no private keys, no custody. The strongest action
  the app takes is a simulation slider.

## Limitations

- Live scan is **best-effort, not guaranteed**: re-tested 13 Dec 2026 with
  Origin `https://mohamad824.github.io`, no keyless mainnet endpoint
  answered `getTokenAccountsByOwner` reliably (OnFinality/Alchemy demo 429
  shared rate-limit, mainnet-beta/PublicNode/Ankr 403, dRPC paid-plan only).
  The recorded demos are the primary experience; live scan succeeds only
  when a public endpoint has quota. Very large wallets may also need a retry. Mint details are checked for up
  to 200 held/delegated mints per scan; anything beyond is reported as
  skipped, not hidden.
- Prices are spot prices from DEX pools via GeckoTerminal; thin pools can be
  stale or manipulable, and “no price found” means no pool was found — not
  proof of worthlessness.
- Compressed NFTs, staking positions and LP positions are out of scope.
- The fee estimate in the simulation assumes ~20 closes per transaction at
  the 5,000-lamport base fee; priority fees are extra.
- Nothing here is financial advice.

## Run locally

```bash
git clone https://github.com/mohamad824/wallet-beres
cd wallet-beres
npm run serve          # http://localhost:8080 (any static server works)
npm test               # 12 unit tests, Node's built-in runner, no dependencies
npm run snapshot       # re-record the demo snapshots from the live chain
```

There is no build step and there are no dependencies: `index.html` +
`styles.css` + vanilla ES modules in `src/`
(`logic.js` pure analysis, `fetch.js` paced data fetching shared by browser
and the snapshot script, `app.js` rendering with HTML-escaping of all
on-chain strings).

## Tests

`node --test` — 12 tests covering base58/address validation, jsonParsed
normalization, rent summation (empty vs. wrapped-SOL vs. frozen), delegate
detection and whole-balance flagging, mint parsing (classic + Token-2022
TLV, authorities, metadata), risk assessment (including the
default-state-initialized non-flag), dust/no-price/concentration valuation,
and action-list ordering. Fixtures are synthetic and labelled as such; real
data lives in the recorded snapshots.

## License

MIT
