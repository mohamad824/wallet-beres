# Wallet Beres — submission draft (Consumer track)

Status: draft ready to paste. Video file is built and attached to the GitHub
release tagged demo-v1; the YouTube upload is still waiting on Zul, so the
video link field stays empty until he uploads it and sends the link back.
All figures below come from the recorded snapshots in
data/demo-snapshots.json, captured 13 December 2026 with SOL at $57.98 via
the CoinGecko keyless API. Nothing in the paste-ready text uses angle
brackets, so it can go into the form and into YouTube as-is.

## Fields

Title:
Wallet Beres — find the SOL locked in your empty Solana token accounts

One-line pitch:
A read-only scanner that shows how much SOL is locked in your empty token
accounts, which approvals are still active, and what powers token issuers
kept for themselves — then tells you, in order, what to do about it.

Live demo:
https://mohamad824.github.io/wallet-beres/
Demo B deep link: https://mohamad824.github.io/wallet-beres/?demo=2

Repository:
https://github.com/mohamad824/wallet-beres

Video:
Waiting on upload by Zul. Files ready in the repo under demo/ (demo.mp4
1920x1080 and demo-720p.mp4) and as assets on the GitHub release demo-v1.
Paste the YouTube link here once uploaded.

X handle:
@MZ255o2

Track:
Consumer

## Description (paste-ready)

Your Solana wallet is probably holding money you forgot about. Every token
you ever received opened a token account with a small SOL rent deposit
locked inside it. Approvals you granted once may still be active. Some
tokens you hold let their issuer freeze, pause, tax, or even move your
balance. Wallet Beres scans any Solana wallet read-only and explains all
of it in plain language, then gives an ordered action list: risk first,
then money, each item with a preview of what changes and safe steps to do
it inside your own wallet app.

The demo uses two real public wallets, found by sampling fee payers of
recent Jupiter aggregator transactions on 13 December 2026 and recorded
with full provenance. Demo B holds just 0.004127319 SOL, yet 93 of its 96
token accounts are empty with 0.08420712 SOL, about $4.88, locked inside —
roughly twenty times its entire SOL balance — and one token, BUNK, makes
up 97.9 percent of its $44.23 in priced holdings. Demo A is a busy trader
with 58 token accounts, 16 empty holding 0.012135975 SOL (about $0.70)
reclaimable, 42 holdings priced at $491.20 including 9 dust holdings worth
$0.37 in total, and 8 held tokens with high issuer powers such as
permanent delegate, transfer hook and pausable Token-2022 extensions.
That is not automatically a scam — regulated tokenized stocks use these
powers deliberately — but holders should know, and now they can see it
without connecting anything. An interactive simulation previews closing
the empty accounts, including estimated base fees and the net SOL back:
for Demo B, 0.000025 SOL in estimated fees against 0.084182 SOL net.

Features: exact reclaimable-rent summation across the classic SPL Token
and Token-2022 programs (wrapped SOL excluded, since its lamports are the
balance), active delegate detection with whole-balance flagging, mint and
freeze authorities plus Token-2022 extensions parsed from raw mint bytes
in the browser, dust and concentration valuation where tokens with no
market are labelled no price found instead of silently counted as zero,
and an ordered action list with previews. Recorded snapshots are labelled
RECORDED and live scans are labelled LIVE, and every figure carries its
source and capture timestamp.

Limitations, honestly: Wallet Beres is read-only by construction — no
wallet connection, no signing, no transaction building, no custody — so it
can explain and simulate but never act for you. Neither demo wallet had an
active delegate, so that check shows zero in the demos; it runs on every
live scan. Live scan is best-effort via public RPCs, which rate-limit or
block getTokenAccountsByOwner, so it may need a retry and the recorded
demos are the primary experience; very large wallets may also need a retry,
and mint details are checked for up to 200 held or delegated mints per
scan, with anything beyond reported as skipped. Prices are spot prices
from DEX pools and can be stale or manipulable on thin pools. Compressed
NFTs, staking positions and LP positions are out of scope, and nothing
here is financial advice.

How this differs from my other entries: the Solana Token DD Agent judges
whether a token is safe to buy and the Zombie Index measures dead tokens
across the ecosystem, while Wallet Beres looks inward at your own wallet
and the money and permissions already sitting in it.

Beres is Indonesian for sorted, or taken care of.

## What role does CoinGecko API play (paste-ready)

CoinGecko data is what turns raw on-chain lamports and token amounts into
numbers a consumer can act on. The SOL/USD price comes from the CoinGecko
keyless API simple/price endpoint ($57.98 at demo capture on 13 December
2026, with GeckoTerminal as fallback), and it prices every reclaimable-rent
figure in the app. Token names, symbols and USD prices come from the
GeckoTerminal keyless API tokens/multi endpoint — CoinGecko's DEX data —
batched at up to 30 mints per call, which powers the holdings valuation,
dust detection and concentration shares. Where GeckoTerminal has no name,
the on-chain TokenMetadata extension fills the gap and is labelled as the
source. No API key is used anywhere, and every figure in the UI carries
its source and capture timestamp so users can tell recorded demo data from
a live scan.

## How does your project use Solana (paste-ready)

Wallet Beres reads Solana mainnet through public RPC only
(api.mainnet-beta.solana.com, falling back to solana-rpc.publicnode.com),
paced with backoff on rate limits: getBalance for the SOL balance,
getTokenAccountsByOwner in jsonParsed form for both the classic SPL Token
program and Token-2022, getMultipleAccounts for raw mint account bytes,
and getMinimumBalanceForRentExemption as a reference figure. Token-2022
mint extensions — permanent delegate, transfer hook, pausable, transfer
fee, default account state, non-transferable, scaled UI amount, mint
close authority — are parsed directly from the mint bytes in the browser
(base layout plus the account-type byte and TLV entries), with no SDK and
no indexer. The close-accounts simulation models Solana's rent deposits
and the 5,000-lamport base fee per signature, batched at about 20 closes
per transaction. The app is read-only by construction: it never connects
a wallet, never signs, and never builds a transaction.

## YouTube title and description (paste-ready, no angle brackets)

Title:
Wallet Beres — Find SOL Locked in Empty Solana Token Accounts (Read-Only Demo)

Description:
Your Solana wallet is probably holding money you forgot about. Every token
you received opened a token account with a small SOL rent deposit locked
inside. Wallet Beres scans any Solana wallet read-only and shows, in plain
language, how much SOL you can reclaim from empty accounts, which
approvals are still active, what powers token issuers kept for themselves,
and what your dust is actually worth.

In this demo, recorded 13 December 2026 with SOL at $57.98: Demo B holds
about 0.0041 SOL, yet 93 of its 96 token accounts are empty with 0.084207
SOL, about $4.88, locked inside — roughly 20 times its entire SOL balance.
Demo A, a busy trader, has 58 token accounts, 16 empty with 0.012136 SOL
(about $0.70) reclaimable, 42 holdings priced at $491.20, 9 dust holdings
worth $0.37, and 8 held tokens with high issuer powers such as permanent
delegate, transfer hook and pausable Token-2022 extensions.

Wallet Beres never connects, never signs and never builds a transaction.
It explains, simulates, and gives you an ordered action list to carry out
in your own wallet app. Neither demo wallet had an active delegate, so
that check shows zero here; it runs on every live scan.

Try it: https://mohamad824.github.io/wallet-beres/
Demo B deep link: https://mohamad824.github.io/wallet-beres/?demo=2
Code: https://github.com/mohamad824/wallet-beres

Price data by CoinGecko and GeckoTerminal. Beres is Indonesian for sorted.

Chapters:
0:00 Your wallet is probably holding money you forgot about
0:17 Demo B: $4.88 locked in 93 empty accounts
0:38 The fix, simulated: net 0.084182 SOL back
1:01 Demo A: a busy trader, 8 tokens with high issuer powers
1:30 An ordered action list: risk first, then money
1:45 How it works: public RPC plus CoinGecko data
2:08 Honest limitations: read-only by construction
2:27 Try Wallet Beres on any Solana address
