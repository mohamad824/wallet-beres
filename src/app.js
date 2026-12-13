import {
  summarizeRent, findDelegates, valueHoldings, assessMintRisks, buildActionList,
  isValidSolanaAddress, shortAddr, fmtSol, fmtUsd, fmtAmount, fmtPct, LAMPORTS_PER_SOL,
} from './logic.js';
import { fetchWalletReport } from './fetch.js';

const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let demos = null;
async function loadDemos() {
  if (!demos) {
    const res = await fetch('data/demo-snapshots.json');
    demos = (await res.json()).snapshots;
  }
  return demos;
}

function tokenLabel(report, mint) {
  const info = report.tokenInfo?.[mint];
  if (info?.symbol) return { main: info.symbol, sub: info.name && info.name !== info.symbol ? info.name : shortAddr(mint) };
  return { main: shortAddr(mint), sub: 'unknown token' };
}

function render(report) {
  const p = report.provenance;
  const rent = summarizeRent(report.accounts, report.solPriceUsd);
  const delegates = findDelegates(report.accounts);
  const valuation = valueHoldings(report.accounts, report.prices);
  const riskyMints = Object.entries(report.mints)
    .map(([mint, m]) => ({
      mint, symbol: report.tokenInfo?.[mint]?.symbol ?? null,
      name: report.tokenInfo?.[mint]?.name ?? null,
      risks: assessMintRisks(m),
      holding: valuation.holdings.find((h) => h.mint === mint) || null,
    }))
    .filter((r) => r.risks.length)
    .sort((a, b) => (b.risks.some((r) => r.level === 'high') - a.risks.some((r) => r.level === 'high'))
      || (b.holding?.valueUsd || 0) - (a.holding?.valueUsd || 0));
  const highRiskCount = riskyMints.filter((r) => r.risks.some((x) => x.level === 'high')).length;
  const actions = buildActionList({ rent, delegates, riskyMints, valuation });
  const solBalance = report.solBalanceLamports / LAMPORTS_PER_SOL;
  const captured = new Date(p.capturedAt).toLocaleString('en-GB', { timeZone: 'UTC' }) + ' UTC';

  const holdingRows = valuation.holdings.map((h) => {
    const t = tokenLabel(report, h.mint);
    return `<tr>
      <td><strong>${esc(t.main)}</strong><br><span class="muted small">${esc(t.sub)}</span>
        ${h.isDust ? '<span class="chip low">dust</span>' : ''}${h.noPrice ? '<span class="chip medium">no price found</span>' : ''}</td>
      <td class="num">${esc(fmtAmount(h.uiAmount))}</td>
      <td class="num">${h.priceUsd != null ? esc(fmtUsd(h.priceUsd)) : '<span class="muted">no price found</span>'}</td>
      <td class="num">${h.valueUsd != null ? esc(fmtUsd(h.valueUsd)) : '—'}</td>
      <td class="hide"><div class="bar" title="${esc(fmtPct(h.shareOfPriced))} of priced holdings"><i style="width:${h.shareOfPriced ? Math.max(1, h.shareOfPriced * 100) : 0}%"></i></div>
        <span class="small muted">${esc(fmtPct(h.shareOfPriced))}</span></td>
    </tr>`;
  }).join('');

  const riskyCards = riskyMints.map((r) => `
    <div class="risk">
      <h3>${esc(r.symbol || shortAddr(r.mint))}${r.name ? ` <span class="muted small">${esc(r.name)}</span>` : ''}
        ${r.holding?.valueUsd != null ? `<span class="muted small">· you hold ${esc(fmtUsd(r.holding.valueUsd))}</span>` : ''}</h3>
      <div class="mono small muted">${esc(r.mint)}</div>
      ${r.risks.map((x) => `<div class="risk"><span class="chip ${x.level}">${x.level}</span><strong>${esc(x.title)}</strong><p>${esc(x.explanation)}</p></div>`).join('')}
    </div>`).join('');

  $('#report').innerHTML = `
  <div class="report-head">
    <span class="pill ${p.mode === 'recorded' ? 'recorded' : 'live'}">${p.mode === 'recorded' ? 'Recorded snapshot' : 'Live scan'}</span>
    <strong>${esc(p.label || 'Wallet report')}</strong>
  </div>
  <div class="mono small">${esc(p.wallet)}</div>
  <p class="muted small">Captured ${esc(captured)} · SOL ${esc(fmtUsd(report.solPriceUsd))} via ${esc(report.solPriceSource)}
    · RPC: ${esc((p.rpcEndpointsUsed || []).join(', '))}</p>

  <div class="grid">
    <div class="stat"><div class="num">${esc(fmtSol(solBalance, 4))}</div><div class="lbl">SOL balance (${esc(fmtUsd(solBalance * report.solPriceUsd))})</div></div>
    <div class="stat highlight"><div class="num">${esc(fmtSol(rent.reclaimableSol))}</div>
      <div class="lbl">locked in ${rent.emptyCount} empty token account${rent.emptyCount === 1 ? '' : 's'} — reclaimable${rent.reclaimableUsd != null ? ` (≈ ${esc(fmtUsd(rent.reclaimableUsd))})` : ''}</div></div>
    <div class="stat"><div class="num">${esc(fmtUsd(valuation.pricedTotalUsd))}</div>
      <div class="lbl">priced token holdings (${valuation.holdings.length} tokens${valuation.noPrice.length ? `, ${valuation.noPrice.length} with no price found` : ''})</div></div>
    <div class="stat ${delegates.length ? 'warn' : ''}"><div class="num">${delegates.length}</div>
      <div class="lbl">active approval${delegates.length === 1 ? '' : 's'} (delegate${delegates.length === 1 ? '' : 's'})</div></div>
    <div class="stat ${highRiskCount ? 'warn' : ''}"><div class="num">${highRiskCount}</div>
      <div class="lbl">held token${highRiskCount === 1 ? '' : 's'} with high issuer powers</div></div>
    <div class="stat"><div class="num">${valuation.dust.length}</div>
      <div class="lbl">dust holdings under $1 (${esc(fmtUsd(valuation.dustTotalUsd))} total)</div></div>
  </div>

  <section class="card">
    <h2>What to do, in order</h2>
    ${actions.length ? actions.map((a) => `
      <div class="action p${a.priority}">
        <strong>${esc(a.title)}</strong>
        <div>${esc(a.detail)}</div>
        <div class="preview">Preview: ${esc(a.preview)}</div>
      </div>`).join('')
      : '<p>Nothing to clean up: no empty accounts, no active approvals, no dust. Beres! ✓</p>'}
  </section>

  <section class="card">
    <h2>1 · SOL locked in empty accounts</h2>
    <p>${rent.emptyCount} of ${rent.totalAccounts} token accounts hold exactly zero tokens.
    Each still contains its rent deposit — ${rent.perAccountLamports.map((l) => esc(fmtSol(l / LAMPORTS_PER_SOL))).join(', ')}
    per account size — totalling <strong>${esc(fmtSol(rent.reclaimableSol))}</strong>${rent.reclaimableUsd != null ? ` (≈ ${esc(fmtUsd(rent.reclaimableUsd))} at the captured SOL price)` : ''}.
    For reference, the current rent-exempt minimum for a standard 165-byte token account is
    ${esc(fmtSol(report.rentExemptLamports165 / LAMPORTS_PER_SOL))} (public RPC, at capture time).
    ${rent.frozenEmptyCount ? `${rent.frozenEmptyCount} of the empty accounts are frozen; those may need the issuer to thaw them before they can close.` : ''}</p>
    ${rent.emptyCount ? `<div class="sim">
      <label for="sim-range"><strong>Simulate closing accounts</strong> (preview only — nothing is signed)</label>
      <input type="range" id="sim-range" min="0" max="${rent.emptyCount}" value="${rent.emptyCount}">
      <div class="out" id="sim-out"></div>
      <p class="small muted">Estimate assumes closes are batched about 20 per transaction at the
      5,000-lamport base fee per signature; priority fees, if any, are extra.</p>
    </div>` : ''}
  </section>

  <section class="card">
    <h2>2 · Active approvals (delegates)</h2>
    ${delegates.length ? delegates.map((d) => {
      const t = tokenLabel(report, d.mint);
      return `<div class="risk"><span class="chip high">active</span>
        <strong>${esc(t.main)}</strong> — <span class="mono small">${esc(d.delegate)}</span>
        can move up to <strong>${esc(d.delegatedUiAmountString ?? d.delegatedUiAmount)}</strong>
        of your ${esc(d.uiAmountString)}${d.canMoveEverything ? ' (your whole balance)' : ''}.
        <p>Preview of revoking: that address loses the permission immediately; your tokens do not move.
        Revoke in your own wallet app — never on a site that asks for your seed phrase.</p></div>`;
    }).join('')
      : '<p>No token account in this wallet has an active delegate. Nobody else has standing permission to move these tokens. ✓</p>'}
  </section>

  <section class="card">
    <h2>3 · Powers token issuers kept for themselves</h2>
    <p class="muted">Read from the mint accounts on-chain (authorities + Token-2022 extensions).
    These powers are not automatically a scam — regulated tokenized stocks use them deliberately —
    but they mean you are trusting the issuer.</p>
    ${riskyCards || '<p>No held mint has a mint/freeze authority or risky Token-2022 extension. ✓</p>'}
  </section>

  <section class="card">
    <h2>4 · Holdings, dust &amp; concentration</h2>
    <p class="muted">Prices and names from GeckoTerminal (CoinGecko DEX data) at capture time.
    “Dust” = worth under $1. Shares are of the priced total; no-price tokens are excluded from shares,
    never counted as $0.</p>
    <table><thead><tr><th>Token</th><th class="num">Amount</th><th class="num">Price</th><th class="num">Value</th><th class="hide">Share</th></tr></thead>
    <tbody>${holdingRows || '<tr><td colspan="5">No token holdings.</td></tr>'}</tbody></table>
  </section>

  <section class="card">
    <h2>Sources &amp; provenance</h2>
    <ul class="steps small">
      ${(p.sources || []).map((s) => `<li>${esc(s)}</li>`).join('')}
      ${p.discovery ? `<li>Demo wallet discovery: ${esc(p.discovery)}</li>` : ''}
      <li>Mint details checked: ${esc(p.mintsChecked)}${p.mintsSkippedByCap ? ` (${esc(p.mintsSkippedByCap)} skipped by the 200-mint cap)` : ''}.</li>
      <li>Mode: ${p.mode === 'recorded'
        ? 'RECORDED snapshot stored in this repo (data/demo-snapshots.json). Numbers are exactly as captured at the time above; the live wallet may have changed since.'
        : 'LIVE scan from your browser just now.'}</li>
    </ul>
  </section>`;

  // Rent simulation slider.
  const range = $('#sim-range');
  if (range) {
    const sorted = [...rent.accounts].sort((a, b) => b.lamports - a.lamports);
    const update = () => {
      const n = Number(range.value);
      const lamports = sorted.slice(0, n).reduce((s, a) => s + a.lamports, 0);
      const signatures = n === 0 ? 0 : Math.ceil(n / 20);
      const fee = signatures * 5000;
      $('#sim-out').innerHTML =
        `Close <strong>${n}</strong> account${n === 1 ? '' : 's'} → get back <strong>${esc(fmtSol(lamports / LAMPORTS_PER_SOL))}</strong>` +
        `${report.solPriceUsd ? ` (≈ ${esc(fmtUsd((lamports / LAMPORTS_PER_SOL) * report.solPriceUsd))})` : ''}, ` +
        `estimated base fees ${esc(fmtSol(fee / LAMPORTS_PER_SOL))} (${signatures} signature${signatures === 1 ? '' : 's'}). ` +
        `Net ≈ <strong>${esc(fmtSol((lamports - fee) / LAMPORTS_PER_SOL))}</strong>.`;
    };
    range.addEventListener('input', update);
    update();
  }
}

function setStatus(msg, isError = false) {
  const el = $('#status');
  el.textContent = msg;
  el.classList.toggle('error', isError);
}

async function showDemo(i) {
  setStatus('Loading recorded demo snapshot…');
  try {
    const snapshots = await loadDemos();
    render(snapshots[i]);
    setStatus(`Showing ${snapshots[i].provenance.label} — recorded ${snapshots[i].provenance.capturedAt}. Paste an address above for a best-effort live scan.`);
  } catch (e) {
    setStatus(`Could not load the demo snapshot: ${e.message}`, true);
  }
}

document.querySelectorAll('[data-demo]').forEach((btn) =>
  btn.addEventListener('click', () => showDemo(Number(btn.dataset.demo))));

$('#scan-form').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const address = $('#address').value.trim();
  if (!isValidSolanaAddress(address)) {
    setStatus('That does not look like a Solana address (base58, 32 bytes). Check and try again.', true);
    return;
  }
  const btn = $('#scan-btn');
  btn.disabled = true;
  try {
    const report = await fetchWalletReport(address, { onProgress: (m) => setStatus(m) });
    render(report);
    setStatus('Live scan complete. Nothing was connected or signed — this was read-only.');
  } catch (e) {
    setStatus(`Live scan failed (${e.message}). Live scan is best-effort via public RPCs, which rate-limit or block this method; wait and retry, or explore a recorded demo below.`, true);
  } finally {
    btn.disabled = false;
  }
});

// Deep links: ?wallet=<address> runs a live scan, ?demo=1|2 opens a demo.
const params = new URLSearchParams(location.search);
if (params.get('wallet') && isValidSolanaAddress(params.get('wallet'))) {
  $('#address').value = params.get('wallet');
  $('#scan-form').requestSubmit();
} else {
  showDemo(params.get('demo') === '2' ? 1 : 0);
}
