// Wallet Beres — pure analysis logic.
// No network, no keys, no signing. Everything here turns already-fetched
// public chain data into plain-language findings, so it can be unit-tested
// in Node and reused unchanged in the browser.

export const LAMPORTS_PER_SOL = 1_000_000_000;
export const TOKEN_PROGRAM = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
export const TOKEN_2022_PROGRAM = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb';
export const DUST_THRESHOLD_USD = 1.0;

// ---------------------------------------------------------------- base58
const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
export function base58Encode(bytes) {
  let zeros = 0;
  while (zeros < bytes.length && bytes[zeros] === 0) zeros++;
  const digits = [0];
  for (let i = zeros; i < bytes.length; i++) {
    let carry = bytes[i];
    for (let j = 0; j < digits.length; j++) {
      carry += digits[j] << 8;
      digits[j] = carry % 58;
      carry = (carry / 58) | 0;
    }
    while (carry) { digits.push(carry % 58); carry = (carry / 58) | 0; }
  }
  let out = '1'.repeat(zeros);
  if (!(bytes.length === zeros)) {
    for (let i = digits.length - 1; i >= 0; i--) out += B58[digits[i]];
  }
  return out;
}
export function base58Decode(str) {
  if (typeof str !== 'string' || str.length === 0) return null;
  const bytes = [0];
  for (const ch of str) {
    const val = B58.indexOf(ch);
    if (val === -1) return null;
    let carry = val;
    for (let j = 0; j < bytes.length; j++) {
      carry += bytes[j] * 58;
      bytes[j] = carry & 0xff;
      carry >>= 8;
    }
    while (carry) { bytes.push(carry & 0xff); carry >>= 8; }
  }
  let zeros = 0;
  while (zeros < str.length && str[zeros] === '1') zeros++;
  const out = new Uint8Array(zeros + (str.length === zeros ? 0 : bytes.length));
  if (str.length !== zeros) {
    for (let i = 0; i < bytes.length; i++) out[zeros + i] = bytes[bytes.length - 1 - i];
  }
  return out;
}
export function isValidSolanaAddress(str) {
  const b = base58Decode((str || '').trim());
  return !!b && b.length === 32;
}
export const shortAddr = (a) => (a && a.length > 12 ? `${a.slice(0, 4)}…${a.slice(-4)}` : a || '');

// ------------------------------------------------- token account handling
// Normalize one getTokenAccountsByOwner (jsonParsed) entry.
export function normalizeTokenAccount(entry, programId) {
  const info = entry?.account?.data?.parsed?.info;
  if (!info) return null;
  return {
    pubkey: entry.pubkey,
    program: programId === TOKEN_2022_PROGRAM ? 'token2022' : 'token',
    mint: info.mint,
    owner: info.owner,
    amountRaw: info.tokenAmount?.amount ?? '0',
    decimals: info.tokenAmount?.decimals ?? 0,
    uiAmount: info.tokenAmount?.uiAmount ?? 0,
    uiAmountString: info.tokenAmount?.uiAmountString ?? '0',
    lamports: entry.account.lamports ?? 0,
    state: info.state ?? 'initialized',
    isNative: !!info.isNative,
    delegate: info.delegate ?? null,
    delegatedAmountRaw: info.delegatedAmount?.amount ?? null,
    delegatedUiAmount: info.delegatedAmount?.uiAmount ?? null,
    delegatedUiAmountString: info.delegatedAmount?.uiAmountString ?? null,
    closeAuthority: info.closeAuthority ?? null,
  };
}

export const isEmpty = (a) => a.amountRaw === '0' || a.uiAmount === 0;
// An empty, non-native token account can be closed by its owner and the
// lamports sitting in it (the rent deposit) come back. Wrapped-SOL accounts
// are excluded: their lamports *are* the balance.
export const isReclaimable = (a) => isEmpty(a) && !a.isNative;

export function summarizeRent(accounts, solPriceUsd) {
  const empty = accounts.filter(isReclaimable);
  const lamports = empty.reduce((s, a) => s + a.lamports, 0);
  const sol = lamports / LAMPORTS_PER_SOL;
  const perAccount = [...new Set(empty.map((a) => a.lamports))].sort((x, y) => y - x);
  return {
    emptyCount: empty.length,
    totalAccounts: accounts.length,
    reclaimableLamports: lamports,
    reclaimableSol: sol,
    reclaimableUsd: solPriceUsd != null ? sol * solPriceUsd : null,
    perAccountLamports: perAccount,
    frozenEmptyCount: empty.filter((a) => a.state === 'frozen').length,
    accounts: empty,
  };
}

export function findDelegates(accounts) {
  return accounts
    .filter((a) => a.delegate)
    .map((a) => ({
      ...a,
      // A delegate that can move the whole balance is the dangerous kind.
      canMoveEverything:
        a.delegatedAmountRaw != null && BigInt(a.delegatedAmountRaw) >= BigInt(a.amountRaw || '0') && a.amountRaw !== '0',
    }))
    .sort((x, y) => (y.delegatedUiAmount || 0) - (x.delegatedUiAmount || 0));
}

// ------------------------------------------------------- mint / extensions
export const EXTENSION_NAMES = {
  1: 'TransferFeeConfig', 2: 'TransferFeeAmount', 3: 'MintCloseAuthority',
  4: 'ConfidentialTransferMint', 5: 'ConfidentialTransferAccount',
  6: 'DefaultAccountState', 7: 'ImmutableOwner', 8: 'MemoTransfer',
  9: 'NonTransferable', 10: 'InterestBearingConfig', 11: 'CpiGuard',
  12: 'PermanentDelegate', 13: 'NonTransferableAccount', 14: 'TransferHook',
  15: 'TransferHookAccount', 16: 'ConfidentialTransferFeeConfig',
  17: 'ConfidentialTransferFeeAmount', 18: 'MetadataPointer',
  19: 'TokenMetadata', 20: 'GroupPointer', 21: 'TokenGroup',
  22: 'GroupMemberPointer', 23: 'TokenGroupMember', 24: 'ConfidentialMintBurn',
  25: 'ScaledUiAmountConfig', 26: 'PausableConfig', 27: 'PausableAccount',
};

function readCOptionPubkey(bytes, offset) {
  // COption<Pubkey>: u32 tag (0 = none, 1 = some) followed by 32 bytes.
  const tag = bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16) | (bytes[offset + 3] << 24);
  if (tag === 0) return null;
  return base58Encode(bytes.slice(offset + 4, offset + 36));
}
function readU32LE(bytes, offset) {
  return (bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16) | (bytes[offset + 3] << 24)) >>> 0;
}
function readTokenMetadata(value) {
  // TokenMetadata: update_authority(32) mint(32) name(len+bytes) symbol uri ...
  try {
    let off = 64;
    const readStr = () => {
      const len = readU32LE(value, off); off += 4;
      const s = new TextDecoder().decode(value.slice(off, off + len)); off += len;
      return s;
    };
    const name = readStr();
    const symbol = readStr();
    return { name, symbol };
  } catch { return null; }
}

// Parse a mint account's raw bytes (classic SPL = 82 bytes; Token-2022 pads
// to 165, one account-type byte at 165, then TLV extensions from 166).
export function parseMint(bytes) {
  if (!bytes || bytes.length < 82) return null;
  const mintAuthority = readCOptionPubkey(bytes, 0);
  const decimals = bytes[44];
  const freezeAuthority = readCOptionPubkey(bytes, 46);
  const extensions = [];
  let metadata = null;
  if (bytes.length > 166) {
    let off = 166;
    while (off + 4 <= bytes.length) {
      const type = bytes[off] | (bytes[off + 1] << 8);
      const len = bytes[off + 2] | (bytes[off + 3] << 8);
      if (type === 0 || off + 4 + len > bytes.length) break;
      const value = bytes.slice(off + 4, off + 4 + len);
      const ext = { type, name: EXTENSION_NAMES[type] || `Unknown(${type})`, length: len };
      if (type === 6) ext.defaultState = value[0]; // 1 initialized, 2 frozen
      if (type === 12) ext.permanentDelegate = base58Encode(value.slice(0, 32));
      if (type === 14) ext.transferHookProgram = base58Encode(value.slice(32, 64));
      if (type === 19) metadata = readTokenMetadata(value);
      extensions.push(ext);
      off += 4 + len;
    }
  }
  return { mintAuthority, freezeAuthority, decimals, extensions, metadata, dataLength: bytes.length };
}

// Plain-language risk read of a parsed mint. Neutral wording: these powers
// are sometimes legitimate (regulated assets use them on purpose) — the
// point is that the holder should know they exist.
export function assessMintRisks(mint) {
  if (!mint) return [];
  const risks = [];
  const has = (t) => mint.extensions.find((e) => e.type === t);
  const pd = has(12);
  if (pd) risks.push({ level: 'high', key: 'permanentDelegate',
    title: 'A permanent delegate can move these tokens',
    explanation: `The issuer named a permanent delegate (${shortAddr(pd.permanentDelegate)}). That address can transfer or burn tokens out of any holder's account without the holder signing. You cannot revoke this — it is built into the token.` });
  const hook = has(14);
  if (hook) risks.push({ level: 'high', key: 'transferHook',
    title: 'Every transfer runs the issuer\u2019s extra code',
    explanation: `A transfer hook (program ${shortAddr(hook.transferHookProgram)}) runs on every transfer and can block it. Selling or moving this token depends on that program allowing it.` });
  const das = has(6);
  if (das && das.defaultState === 2) risks.push({ level: 'high', key: 'defaultFrozen',
    title: 'New accounts for this token start frozen',
    explanation: 'Accounts are created frozen and only the issuer can thaw them. Tokens sent to a fresh account may be stuck until the issuer acts.' });
  if (has(9)) risks.push({ level: 'high', key: 'nonTransferable',
    title: 'This token cannot be transferred',
    explanation: 'The mint is non-transferable: it can be held or burned, but not sent or sold.' });
  if (has(26)) risks.push({ level: 'medium', key: 'pausable',
    title: 'The issuer can pause all transfers',
    explanation: 'A pause switch exists on this mint. While paused, nobody can move the token.' });
  if (mint.freezeAuthority) risks.push({ level: 'medium', key: 'freezeAuthority',
    title: 'The issuer can freeze your account',
    explanation: `A freeze authority (${shortAddr(mint.freezeAuthority)}) can freeze your token account so nothing can move out of it.` });
  if (mint.mintAuthority) risks.push({ level: 'medium', key: 'mintAuthority',
    title: 'More of this token can still be created',
    explanation: `A mint authority (${shortAddr(mint.mintAuthority)}) can create new supply at any time, which can dilute existing holders.` });
  if (has(1)) risks.push({ level: 'low', key: 'transferFee',
    title: 'A fee is taken on transfers',
    explanation: 'This token charges a transfer fee set by the issuer, so the receiver gets less than you send.' });
  if (has(25)) risks.push({ level: 'low', key: 'scaledUiAmount',
    title: 'Displayed balances are scaled by the issuer',
    explanation: 'The balance your wallet shows is the raw amount multiplied by an issuer-set factor (used e.g. for stock splits). The shown number can change without any transfer.' });
  if (has(3)) risks.push({ level: 'low', key: 'mintCloseAuthority',
    title: 'The issuer can close this mint',
    explanation: 'A mint close authority exists; the mint account itself can be shut down by the issuer once supply is zero.' });
  return risks;
}

// ------------------------------------------------------------ valuation
// prices: { [mint]: usdPrice | null } — null means "no price found", which
// is reported as such, never as $0.
export function valueHoldings(accounts, prices) {
  const holdings = accounts
    .filter((a) => !isEmpty(a))
    .map((a) => {
      const price = prices[a.mint] ?? null;
      const usd = price != null ? a.uiAmount * price : null;
      return { ...a, priceUsd: price, valueUsd: usd,
        isDust: usd != null && usd < DUST_THRESHOLD_USD,
        noPrice: price == null };
    })
    .sort((x, y) => (y.valueUsd ?? -1) - (x.valueUsd ?? -1));
  const pricedTotalUsd = holdings.reduce((s, h) => s + (h.valueUsd || 0), 0);
  for (const h of holdings) {
    h.shareOfPriced = h.valueUsd != null && pricedTotalUsd > 0 ? h.valueUsd / pricedTotalUsd : null;
  }
  return {
    holdings,
    pricedTotalUsd,
    dust: holdings.filter((h) => h.isDust),
    dustTotalUsd: holdings.filter((h) => h.isDust).reduce((s, h) => s + h.valueUsd, 0),
    noPrice: holdings.filter((h) => h.noPrice),
  };
}

// ------------------------------------------------------------ action list
// Ordered by risk first, then money. Each action is a preview only —
// Wallet Beres never signs anything.
export function buildActionList({ rent, delegates, riskyMints, valuation }) {
  const actions = [];
  for (const d of delegates) {
    actions.push({ kind: 'revoke-delegate', priority: 1,
      title: `Revoke the approval on ${shortAddr(d.mint)}`,
      detail: `${shortAddr(d.delegate)} can currently move up to ${d.delegatedUiAmountString ?? d.delegatedUiAmount} of this token from your account${d.canMoveEverything ? ' — that is your whole balance' : ''}. Revoking removes that permission; your tokens stay where they are.`,
      preview: 'After revoking: the delegate can no longer move any of this token. Nothing else changes.' });
  }
  if (rent.emptyCount > 0) {
    actions.push({ kind: 'reclaim-rent', priority: 2,
      title: `Close ${rent.emptyCount} empty token account${rent.emptyCount === 1 ? '' : 's'} and reclaim ${rent.reclaimableSol.toFixed(6)} SOL`,
      detail: `These accounts hold zero tokens but still lock up a rent deposit. Closing them returns the deposit to your wallet${rent.reclaimableUsd != null ? ` (about $${rent.reclaimableUsd.toFixed(2)})` : ''}. Many closes can be batched into one transaction; the network base fee is 5,000 lamports (0.000005 SOL) per signature.`,
      preview: `After closing: +${rent.reclaimableSol.toFixed(6)} SOL in your wallet, ${rent.emptyCount} fewer empty accounts. If you receive one of these tokens again, a new account is created then.` });
  }
  const highRisk = riskyMints.filter((m) => m.risks.some((x) => x.level === 'high'));
  if (highRisk.length > 0) {
    const names = highRisk.map((r) => r.symbol || shortAddr(r.mint)).join(', ');
    const powers = [...new Set(highRisk.flatMap((r) =>
      r.risks.filter((x) => x.level === 'high').map((x) => x.title.toLowerCase())))].join('; ');
    actions.push({ kind: 'review-risky-token', priority: 3,
      title: `Know the issuer powers on ${highRisk.length} held token${highRisk.length === 1 ? '' : 's'} (${names})`,
      detail: `Across these tokens: ${powers}. This is not automatically a scam — regulated assets use these powers deliberately — but you are trusting each issuer. Details per token are in section 3 below.`,
      preview: 'No action is taken for you. Decide whether you are comfortable holding tokens with these powers.' });
  }
  if (valuation.dust.length > 0) {
    actions.push({ kind: 'review-dust', priority: 4,
      title: `Review ${valuation.dust.length} dust holding${valuation.dust.length === 1 ? '' : 's'} worth $${valuation.dustTotalUsd.toFixed(2)} in total`,
      detail: 'Each is worth under $1 at current prices. Selling dust usually costs more in fees and slippage than it returns; the rent locked in each account is often worth more than the token.',
      preview: 'Options: leave it, swap it if a route exists, or burn-and-close to recover the account rent. Burning is irreversible — check the value first.' });
  }
  if (valuation.noPrice.length > 0) {
    actions.push({ kind: 'review-no-price', priority: 5,
      title: `${valuation.noPrice.length} holding${valuation.noPrice.length === 1 ? ' has' : 's have'} no price found`,
      detail: 'No market price was found on GeckoTerminal for these mints. That usually means no active trading pool — treat them as illiquid until proven otherwise, not as worth $0 for certain.',
      preview: 'No value is assumed for these in any total on this page.' });
  }
  return actions.sort((a, b) => a.priority - b.priority);
}

// ------------------------------------------------------------ formatting
export const fmtSol = (sol, dp = 6) => `${Number(sol).toLocaleString('en-US', { minimumFractionDigits: dp, maximumFractionDigits: dp })} SOL`;
export const fmtUsd = (usd) => usd == null ? 'no price found'
  : `$${Number(usd).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: usd < 0.01 && usd > 0 ? 6 : 2 })}`;
export const fmtAmount = (n) => Number(n).toLocaleString('en-US', { maximumFractionDigits: 6 });
export const fmtPct = (share) => share == null ? '—' : `${(share * 100).toFixed(1)}%`;
