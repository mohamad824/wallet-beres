// Records the demo snapshots shipped with the site, from real public
// wallets. Re-running refreshes them; provenance (address, capture time,
// sources) is stored inside the JSON and shown in the UI as RECORDED data.
//
// Demo wallets were found on 2026-12-13 by sampling fee payers of recent
// Jupiter aggregator transactions and scanning them read-only:
//  - BM9d…HKt: a busy trader wallet — dozens of holdings including
//    Token-2022 mints with permanent-delegate / transfer-hook powers.
//  - ALkZ…MSi: an empty-account-heavy wallet — almost every token account
//    sits at zero balance with rent still locked inside.
import { writeFileSync } from 'node:fs';
import { fetchWalletReport } from '../src/fetch.js';
import { summarizeRent, findDelegates, valueHoldings, assessMintRisks } from '../src/logic.js';

const DEMOS = [
  { address: 'BM9d71U6CR68sMz2GxTgUDFFcVjeE45qddoDZbXCHfKt',
    label: 'Demo A — busy trader wallet (public address)' },
  { address: 'ALkZZ11ajpvXfPKxgAizZv5cJt5Fq29zYLrsfFeshMSi',
    label: 'Demo B — empty-account-heavy wallet (public address)' },
];

const snapshots = [];
for (const demo of DEMOS) {
  console.log(`Fetching ${demo.address} …`);
  const report = await fetchWalletReport(demo.address, {
    label: demo.label,
    onProgress: (m) => console.log('  ' + m),
  });
  report.provenance.mode = 'recorded';
  report.provenance.discovery =
    'Fee payer sampled from recent Jupiter aggregator (JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4) transactions on 2026-12-13, then scanned read-only.';
  snapshots.push(report);

  const rent = summarizeRent(report.accounts, report.solPriceUsd);
  const delegates = findDelegates(report.accounts);
  const valuation = valueHoldings(report.accounts, report.prices);
  const risky = Object.entries(report.mints)
    .map(([mint, m]) => ({ mint, risks: assessMintRisks(m) }))
    .filter((r) => r.risks.length);
  console.log(JSON.stringify({
    wallet: demo.address,
    capturedAt: report.provenance.capturedAt,
    solBalance: report.solBalanceLamports / 1e9,
    solPriceUsd: report.solPriceUsd,
    tokenAccounts: report.accounts.length,
    emptyAccounts: rent.emptyCount,
    reclaimableSol: rent.reclaimableSol,
    reclaimableUsd: rent.reclaimableUsd,
    delegates: delegates.length,
    holdings: valuation.holdings.length,
    pricedTotalUsd: valuation.pricedTotalUsd,
    dustCount: valuation.dust.length,
    dustTotalUsd: valuation.dustTotalUsd,
    noPriceCount: valuation.noPrice.length,
    riskyMints: risky.map((r) => ({
      mint: r.mint,
      symbol: report.tokenInfo[r.mint]?.symbol ?? null,
      risks: r.risks.map((x) => `${x.level}:${x.key}`),
    })),
  }, null, 1));
}

writeFileSync(new URL('../data/demo-snapshots.json', import.meta.url),
  JSON.stringify({ generatedAt: new Date().toISOString(), snapshots }, null, 1));
console.log('Wrote data/demo-snapshots.json');
