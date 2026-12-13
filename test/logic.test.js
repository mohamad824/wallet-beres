// Unit tests for Wallet Beres logic. All fixtures here are SYNTHETIC
// (constructed byte-by-byte) — real wallet data lives in data/ snapshots.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  base58Encode, base58Decode, isValidSolanaAddress, normalizeTokenAccount,
  summarizeRent, findDelegates, parseMint, assessMintRisks, valueHoldings,
  buildActionList, TOKEN_PROGRAM, TOKEN_2022_PROGRAM,
} from '../src/logic.js';

const acct = (over = {}) => ({
  pubkey: 'Acct1111111111111111111111111111111111111111', program: 'token',
  mint: 'Mint1111111111111111111111111111111111111111', owner: 'Owner',
  amountRaw: '0', decimals: 6, uiAmount: 0, uiAmountString: '0',
  lamports: 2039280, state: 'initialized', isNative: false,
  delegate: null, delegatedAmountRaw: null, delegatedUiAmount: null,
  delegatedUiAmountString: null, closeAuthority: null, ...over,
});

test('base58 round-trips and validates addresses', () => {
  const bytes = new Uint8Array(32).fill(7);
  const enc = base58Encode(bytes);
  assert.deepEqual([...base58Decode(enc)], [...bytes]);
  assert.equal(isValidSolanaAddress('EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'), true);
  assert.equal(isValidSolanaAddress('not an address!'), false);
  assert.equal(isValidSolanaAddress('1111'), false); // valid base58, wrong length
  assert.equal(base58Encode(new Uint8Array(32)), '11111111111111111111111111111111');
});

test('normalizeTokenAccount reads delegate and amounts from jsonParsed shape', () => {
  const entry = { pubkey: 'A1', account: { lamports: 2039280, data: { parsed: { info: {
    mint: 'M1', owner: 'O1', state: 'initialized',
    tokenAmount: { amount: '5000000', decimals: 6, uiAmount: 5, uiAmountString: '5' },
    delegate: 'D1', delegatedAmount: { amount: '5000000', decimals: 6, uiAmount: 5, uiAmountString: '5' },
  } } } } };
  const a = normalizeTokenAccount(entry, TOKEN_2022_PROGRAM);
  assert.equal(a.program, 'token2022');
  assert.equal(a.delegate, 'D1');
  assert.equal(a.uiAmount, 5);
  assert.equal(normalizeTokenAccount({ account: { data: {} } }, TOKEN_PROGRAM), null);
});

test('rent: only empty non-native accounts count, lamports summed exactly', () => {
  const accounts = [
    acct({ lamports: 2039280 }),
    acct({ lamports: 767520, program: 'token2022' }),
    acct({ amountRaw: '100', uiAmount: 0.0001 }),               // not empty
    acct({ isNative: true, lamports: 5000000 }),                // wrapped SOL
    acct({ lamports: 2039280, state: 'frozen' }),
  ];
  const r = summarizeRent(accounts, 58.11);
  assert.equal(r.emptyCount, 3);
  assert.equal(r.reclaimableLamports, 2039280 + 767520 + 2039280);
  assert.equal(r.reclaimableSol, (2039280 + 767520 + 2039280) / 1e9);
  assert.ok(Math.abs(r.reclaimableUsd - r.reclaimableSol * 58.11) < 1e-12);
  assert.equal(r.frozenEmptyCount, 1);
  assert.deepEqual(r.perAccountLamports, [2039280, 767520]);
});

test('rent: USD is null (not invented) when SOL price is missing', () => {
  assert.equal(summarizeRent([acct()], null).reclaimableUsd, null);
});

test('delegates: found, sorted, whole-balance flag set', () => {
  const accounts = [
    acct({ mint: 'M1', amountRaw: '100', uiAmount: 100, delegate: 'D1', delegatedAmountRaw: '40', delegatedUiAmount: 40, delegatedUiAmountString: '40' }),
    acct({ mint: 'M2', amountRaw: '50', uiAmount: 50, delegate: 'D2', delegatedAmountRaw: '50', delegatedUiAmount: 50, delegatedUiAmountString: '50' }),
    acct({ mint: 'M3', amountRaw: '9', uiAmount: 9 }),
  ];
  const d = findDelegates(accounts);
  assert.equal(d.length, 2);
  assert.equal(d[0].mint, 'M2'); // larger delegated amount first? 50 > 40
  assert.equal(d[0].canMoveEverything, true);
  assert.equal(d[1].canMoveEverything, false);
});

// Build a synthetic Token-2022 mint with the given TLV extensions.
function syntheticMint({ mintAuth = null, freezeAuth = null, extensions = [] } = {}) {
  const tlv = [];
  for (const [type, value] of extensions) {
    tlv.push(type & 0xff, type >> 8, value.length & 0xff, value.length >> 8, ...value);
  }
  const bytes = new Uint8Array(166 + tlv.length);
  if (mintAuth) { bytes[0] = 1; bytes.set(mintAuth, 4); }
  bytes[44] = 6; bytes[45] = 1;
  if (freezeAuth) { bytes[46] = 1; bytes.set(freezeAuth, 50); }
  bytes[165] = 1; // account type: mint
  bytes.set(tlv, 166);
  return bytes;
}

test('parseMint: classic 82-byte mint, authorities read from COption slots', () => {
  const bytes = new Uint8Array(82);
  bytes[0] = 1; bytes.set(new Uint8Array(32).fill(3), 4);
  bytes[44] = 6; bytes[45] = 1;
  const m = parseMint(bytes);
  assert.equal(m.mintAuthority, base58Encode(new Uint8Array(32).fill(3)));
  assert.equal(m.freezeAuthority, null);
  assert.equal(m.decimals, 6);
  assert.deepEqual(m.extensions, []);
  assert.equal(parseMint(new Uint8Array(10)), null);
});

test('parseMint + assessMintRisks: permanent delegate, hook, frozen default', () => {
  const pd = new Uint8Array(32).fill(9);
  const hookProg = new Uint8Array(32).fill(5);
  const bytes = syntheticMint({ freezeAuth: new Uint8Array(32).fill(2), extensions: [
    [12, pd],
    [14, [...new Uint8Array(32), ...hookProg]],
    [6, [2]],
    [1, new Array(108).fill(0)],
    [26, new Array(33).fill(0)],
  ] });
  const m = parseMint(bytes);
  assert.deepEqual(m.extensions.map((e) => e.name),
    ['PermanentDelegate', 'TransferHook', 'DefaultAccountState', 'TransferFeeConfig', 'PausableConfig']);
  assert.equal(m.extensions[0].permanentDelegate, base58Encode(pd));
  assert.equal(m.extensions[1].transferHookProgram, base58Encode(hookProg));
  const risks = assessMintRisks(m);
  const keys = risks.map((r) => r.key);
  for (const k of ['permanentDelegate', 'transferHook', 'defaultFrozen', 'pausable', 'freezeAuthority', 'transferFee'])
    assert.ok(keys.includes(k), `missing risk ${k}`);
  assert.equal(risks.find((r) => r.key === 'permanentDelegate').level, 'high');
});

test('assessMintRisks: default state initialized (1) is not flagged as frozen', () => {
  const m = parseMint(syntheticMint({ extensions: [[6, [1]]] }));
  assert.equal(assessMintRisks(m).length, 0);
});

test('parseMint: token metadata name/symbol extracted', () => {
  const enc = (s) => { const b = [...new TextEncoder().encode(s)]; return [b.length, 0, 0, 0, ...b]; };
  const value = [...new Uint8Array(64), ...enc('Example Token'), ...enc('EXMPL'), ...enc('https://example.invalid')];
  const m = parseMint(syntheticMint({ extensions: [[19, value]] }));
  assert.deepEqual(m.metadata, { name: 'Example Token', symbol: 'EXMPL' });
});

test('valuation: dust, no-price (never $0), concentration shares', () => {
  const accounts = [
    acct({ mint: 'BIG', amountRaw: '10', uiAmount: 10 }),
    acct({ mint: 'DUST', amountRaw: '1000', uiAmount: 1000 }),
    acct({ mint: 'NOPRICE', amountRaw: '5', uiAmount: 5 }),
    acct({ mint: 'EMPTY', amountRaw: '0', uiAmount: 0 }),
  ];
  const v = valueHoldings(accounts, { BIG: 10, DUST: 0.0005, NOPRICE: null });
  assert.equal(v.holdings.length, 3);
  assert.equal(v.pricedTotalUsd, 100.5);
  assert.equal(v.dust.length, 1);
  assert.equal(v.dust[0].mint, 'DUST');
  assert.equal(v.noPrice.length, 1);
  assert.equal(v.noPrice[0].valueUsd, null);
  const big = v.holdings.find((h) => h.mint === 'BIG');
  assert.ok(Math.abs(big.shareOfPriced - 100 / 100.5) < 1e-12);
});

test('action list: delegates first, then rent, then dust; previews present', () => {
  const accounts = [
    acct({ mint: 'M1', amountRaw: '100', uiAmount: 100, delegate: 'D1', delegatedAmountRaw: '100', delegatedUiAmount: 100, delegatedUiAmountString: '100' }),
    acct({ mint: 'E1' }), acct({ mint: 'E2' }),
    acct({ mint: 'DUST', amountRaw: '1', uiAmount: 1 }),
  ];
  const actions = buildActionList({
    rent: summarizeRent(accounts, 50),
    delegates: findDelegates(accounts),
    riskyMints: [{ mint: 'M1', symbol: 'EX', risks: [{ level: 'high', title: 'A permanent delegate can move these tokens' }] }],
    valuation: valueHoldings(accounts, { M1: 2, DUST: 0.1 }),
  });
  assert.deepEqual(actions.map((a) => a.kind),
    ['revoke-delegate', 'reclaim-rent', 'review-risky-token', 'review-dust']);
  assert.ok(actions.every((a) => a.preview && a.detail));
  assert.match(actions[1].title, /Close 2 empty token accounts/);
});

test('action list: clean wallet produces no actions', () => {
  const accounts = [acct({ mint: 'M1', amountRaw: '10', uiAmount: 10 })];
  const actions = buildActionList({
    rent: summarizeRent(accounts, 50), delegates: [],
    riskyMints: [], valuation: valueHoldings(accounts, { M1: 5 }),
  });
  assert.deepEqual(actions, []);
});
