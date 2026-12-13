#!/usr/bin/env python3
"""Build the Wallet Beres demo video from the real dashboard screenshots.

Narration: Piper TTS running locally (en_US-lessac-medium), no paid API.
Every number below was cross-checked against data/demo-snapshots.json
(snapshot 2026-12-13, SOL $57.98 via CoinGecko) and the dashboard cards:
  Demo A BM9d...HfKt: 58 accounts, 16 empty, 0.012136 SOL (~$0.70),
    42 holdings $491.20, 9 dust $0.37, 0 delegates, 8 high-issuer-power tokens.
  Demo B ALkZ...HMSi: balance 0.004127319 SOL, 93/96 empty,
    0.08420712 SOL (~$4.88, about 20x balance), 3 holdings $44.23,
    BUNK 97.9% of priced holdings, sim fees 0.000025 SOL, net 0.084182 SOL.
Usage: PIPER=/path/to/piper VOICE=/path/to/en_US-lessac-medium.onnx \
       python3 demo/build_video.py
"""
import json, os, subprocess, sys, textwrap, wave
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
DEMO = ROOT / "demo"
WORK = Path("/tmp/wallet-beres-video")
WORK.mkdir(parents=True, exist_ok=True)
PIPER = os.environ.get("PIPER", "piper")
VOICE = os.environ.get("VOICE", "en_US-lessac-medium.onnx")

W, H, CAP_H = 1920, 1080, 168
GREEN, DARK, BG, AMBER, MUTED = (11, 110, 57), (16, 36, 26), (244, 247, 244), (180, 110, 0), (90, 105, 95)
FB = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
FR = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
def font(bold, size): return ImageFont.truetype(FB if bold else FR, size)

# (spoken text for TTS, caption text with exact figures)
SCENES = [
 ("problem", "Your wallet is probably holding money you forgot about", [
  ("Your Solana wallet is probably holding money you forgot about.",
   "Your Solana wallet is probably holding money you forgot about."),
  ("Every token you ever received opened a token account, and each one locks a small SOL rent deposit.",
   "Every token you received opened a token account locking a small SOL rent deposit."),
  ("Approvals can stay active, issuers can keep powerful controls, and dust piles up.",
   "Approvals can stay active, issuers can keep powerful controls, and dust piles up."),
  ("Wallet Beres scans any wallet read-only, and explains it all in plain language.",
   "Wallet Beres scans any wallet read-only and explains it in plain language."),
 ]),
 ("demo-b", "Demo B: $4.88 locked in 93 empty accounts", [
  ("Here is a real public wallet, recorded on the thirteenth of December, twenty twenty-six.",
   "A real public wallet, recorded 13 December 2026 (Demo B)."),
  ("Its SOL balance is just about zero point zero zero four one SOL.",
   "SOL balance: about 0.0041 SOL."),
  ("But ninety-three of its ninety-six token accounts are empty, locking zero point zero eight four two zero seven SOL, about four dollars eighty-eight.",
   "But 93 of 96 token accounts are empty, locking 0.084207 SOL, about $4.88."),
  ("That is roughly twenty times the wallet's entire SOL balance, sitting in accounts that hold nothing.",
   "Roughly 20 times the wallet's entire SOL balance, in accounts holding nothing."),
 ]),
 ("demo-b-action", "The fix, simulated: net 0.084182 SOL back", [
  ("The same wallet holds three priced tokens worth forty-four dollars twenty-three, and one token, BUNK, is ninety-seven point nine percent of that value.",
   "3 priced tokens worth $44.23; BUNK alone is 97.9% of that value."),
  ("Wallet Beres puts the fix first: close the ninety-three empty accounts.",
   "Wallet Beres puts the fix first: close the 93 empty accounts."),
  ("The simulation estimates base fees of zero point zero zero zero zero two five SOL, for a net of about zero point zero eight four one eight two SOL back.",
   "Simulation: estimated base fees 0.000025 SOL, net about 0.084182 SOL back."),
  ("Nothing is signed. It is a preview only.",
   "Nothing is signed. It is a preview only."),
 ]),
 ("demo-a", "Demo A: a busy trader, 8 tokens with high issuer powers", [
  ("Demo A is a busy trader: fifty-eight token accounts, sixteen empty, with zero point zero one two one three six SOL, about seventy cents, reclaimable.",
   "Demo A, busy trader: 58 token accounts, 16 empty, 0.012136 SOL (about $0.70) reclaimable."),
  ("Forty-two holdings are priced at four hundred ninety-one dollars twenty, including nine dust holdings worth thirty-seven cents in total.",
   "42 holdings priced at $491.20, including 9 dust holdings worth $0.37 in total."),
  ("More importantly, eight held tokens carry high issuer powers: permanent delegate, transfer hook, pausable, and similar Token twenty twenty-two extensions.",
   "8 held tokens carry high issuer powers: permanent delegate, transfer hook, pausable and similar Token-2022 extensions."),
  ("That is not automatically a scam. Regulated assets use these powers deliberately. The point is that holders should know.",
   "Not automatically a scam: regulated assets use these powers deliberately. Holders should know."),
 ]),
 ("actions", "An ordered action list: risk first, then money", [
  ("So the app gives an ordered action list: risk first, then money.",
   "An ordered action list: risk first, then money."),
  ("Each item previews what changes, with safe steps to do it inside your own wallet app.",
   "Each item previews what changes, with safe steps for your own wallet app."),
  ("It also checks active approvals, called delegates: another address that can still move your tokens, and whether that covers your whole balance.",
   "It also checks active approvals (delegates) that can still move your tokens."),
 ]),
 ("how", "How it works: public RPC plus CoinGecko data", [
  ("Public Solana RPC reads balances, token accounts for both token programs, and mint bytes, parsed in your browser to find Token twenty twenty-two extensions.",
   "Public Solana RPC reads balances, token accounts (both programs) and mint bytes, parsed in-browser for Token-2022 extensions."),
  ("CoinGecko's keyless API provides the SOL price, fifty-seven dollars ninety-eight in these snapshots, and GeckoTerminal provides token names and prices.",
   "CoinGecko keyless API: SOL price ($57.98 in these snapshots). GeckoTerminal: token names and prices."),
  ("Every figure carries its source and capture timestamp, and recorded demos are labelled separately from live scans.",
   "Every figure carries its source and timestamp. Recorded demos are labelled; live scans say LIVE."),
 ]),
 ("limits", "Honest limitations: read-only by construction", [
  ("Wallet Beres never connects, never signs, and never builds a transaction.",
   "Read-only by construction: never connects, never signs, never builds a transaction."),
  ("Neither demo wallet had an active delegate, so that check shows zero here. It runs on every live scan.",
   "Neither demo had an active delegate (shown as 0); the check runs on every live scan."),
  ("Prices come from DEX pools and can be stale, tokens with no market say no price found, and compressed NFTs, staking and LP positions are out of scope.",
   "DEX prices can be stale; no market means 'no price found'. Compressed NFTs, staking and LP positions are out of scope."),
 ]),
 ("close", "Try Wallet Beres on any Solana address", [
  ("Try it on any Solana address at mohamad eight two four dot github dot io slash wallet-beres, or open Demo B directly with question mark demo equals two.",
   "Live: mohamad824.github.io/wallet-beres  (Demo B: ?demo=2)"),
  ("The code is open source on GitHub. Beres is Indonesian for sorted.",
   "Open source: github.com/mohamad824/wallet-beres. 'Beres' is Indonesian for sorted."),
  ("Price data by CoinGecko and GeckoTerminal. Thanks for watching.",
   "Price data by CoinGecko and GeckoTerminal. Thanks for watching."),
 ]),
]

def base_slide(title):
    im = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(im)
    d.rectangle([0, 0, W, 118], fill=GREEN)
    d.text((64, 30), "Wallet Beres", font=font(True, 40), fill=(255, 255, 255))
    tw = d.textlength(title, font=font(True, 40))
    d.text((W - 64 - tw, 30), title, font=font(True, 40), fill=(255, 255, 255))
    d.rectangle([0, H - CAP_H, W, H], fill=DARK)  # reserved caption bar
    return im, d

def paste_crop(im, src, box, max_w, max_h, cx=W // 2, top=150):
    crop = Image.open(ROOT / src).convert("RGB").crop(box)
    s = min(max_w / crop.width, max_h / crop.height)
    crop = crop.resize((int(crop.width * s), int(crop.height * s)), Image.LANCZOS)
    x, y = cx - crop.width // 2, top + (max_h - crop.height) // 2
    d = ImageDraw.Draw(im)
    d.rounded_rectangle([x - 6, y - 6, x + crop.width + 6, y + crop.height + 6], 14, outline=(200, 212, 202), width=3)
    im.paste(crop, (x, y))
    return crop.height

def bullets(d, items, x, y, size=40, gap=26, width=34):
    for head, body in items:
        d.ellipse([x, y + 14, x + 16, y + 30], fill=GREEN)
        d.text((x + 36, y), head, font=font(True, size), fill=DARK)
        y += size + 10
        for line in textwrap.wrap(body, width):
            d.text((x + 36, y), line, font=font(False, size - 6), fill=MUTED)
            y += size + 2
        y += gap
    return y

def chips(d, items, y):
    size = 38
    while size > 24 and sum(d.textlength(t, font=font(True, size)) + 64 for t in items) + 24 * (len(items) - 1) > W - 120:
        size -= 2
    total = sum(d.textlength(t, font=font(True, size)) + 64 for t in items) + 24 * (len(items) - 1)
    x = (W - total) // 2
    for t in items:
        w = d.textlength(t, font=font(True, size)) + 64
        d.rounded_rectangle([x, y, x + w, y + 84], 42, fill=(225, 242, 230), outline=GREEN, width=3)
        d.text((x + 32, y + (84 - size) // 2 - 4), t, font=font(True, size), fill=(8, 80, 42))
        x += w + 24

def make_slides():
    paths = []
    for name, title, _ in SCENES:
        im, d = base_slide(title)
        if name == "problem":
            y = 210
            for line in ["Your wallet is probably holding", "money you forgot about."]:
                tw = d.textlength(line, font=font(True, 92))
                d.text(((W - tw) / 2, y), line, font=font(True, 92), fill=DARK); y += 118
            sub = "Locked rent, active approvals, issuer powers and dust — explained read-only."
            tw = d.textlength(sub, font=font(False, 42))
            d.text(((W - tw) / 2, y + 26), sub, font=font(False, 42), fill=MUTED)
            chips(d, ["Read-only — never signs", "No API key, no account", "Prices: CoinGecko / GeckoTerminal"], 700)
        elif name == "demo-b":
            paste_crop(im, "docs/dashboard-demo-b.png", (140, 545, 1140, 925), 1760, 640)
            chips(d, ["Balance about 0.0041 SOL", "93 of 96 accounts empty", "0.084207 SOL locked (about $4.88)"], 812)
        elif name == "demo-b-action":
            paste_crop(im, "docs/dashboard-demo-b.png", (160, 920, 1120, 1750), 1500, 730)
        elif name == "demo-a":
            paste_crop(im, "docs/dashboard.png", (140, 545, 1140, 925), 1760, 640)
            chips(d, ["16 empty accounts", "42 holdings: $491.20", "9 dust: $0.37", "8 high issuer powers"], 812)
        elif name == "actions":
            paste_crop(im, "docs/dashboard.png", (160, 925, 1120, 1575), 1580, 730)
        elif name == "how":
            bullets(d, [
                ("Solana public RPC", "getBalance, getTokenAccountsByOwner for both token programs, getMultipleAccounts for mint bytes. Token-2022 extensions parsed in your browser."),
                ("CoinGecko keyless API", "SOL/USD price: $57.98 at snapshot capture, 13 December 2026."),
                ("GeckoTerminal keyless API", "Token names, symbols and USD prices. Every figure shows source and timestamp."),
            ], 220, 190, size=46, width=62)
        elif name == "limits":
            bullets(d, [
                ("Read-only by construction", "No wallet connection, no signing, no transaction building, no custody."),
                ("Delegates: 0 in both demos", "The approval check is real and runs on every live scan; these wallets simply had none."),
                ("Prices can be stale", "DEX pool prices; 'no price found' is labelled, never counted as $0. Compressed NFTs, staking and LP positions are out of scope."),
            ], 220, 190, size=46, width=62)
        elif name == "close":
            y = 230
            for line, size, bold, col in [
                ("mohamad824.github.io/wallet-beres", 76, True, GREEN),
                ("Demo B deep link:  ?demo=2", 48, True, DARK),
                ("github.com/mohamad824/wallet-beres", 48, False, MUTED),
                ("Price data by CoinGecko and GeckoTerminal", 40, False, MUTED),
            ]:
                tw = d.textlength(line, font=font(bold, size))
                d.text(((W - tw) / 2, y), line, font=font(bold, size), fill=col); y += size + 52
        p = WORK / f"slide-{name}.png"
        im.save(p); paths.append(p)
    return paths

def synth(text, out):
    subprocess.run([PIPER, "-m", VOICE, "--length-scale", "0.78",
                    "--sentence-silence", "0.15", "-f", str(out)],
                   input=text.encode(), check=True, capture_output=True)
    with wave.open(str(out)) as w:
        return w.getnframes() / w.getframerate()

def ts(sec, srt=False):
    ms = int(round(sec * 1000)); h, ms = divmod(ms, 3600000); m, ms = divmod(ms, 60000); s, ms = divmod(ms, 1000)
    sep = "," if srt else "."
    return f"{h:02d}:{m:02d}:{s:02d}{sep}{ms:03d}"

def main():
    slides = make_slides()
    # narration files
    with open(DEMO / "narration.txt", "w") as f:
        f.write("Wallet Beres demo narration (English, Piper TTS en_US-lessac-medium, local)\n")
        f.write("Figures cross-checked against data/demo-snapshots.json, snapshot 2026-12-13, SOL $57.98 via CoinGecko.\n\n")
        for name, title, lines in SCENES:
            f.write(f"[{name}] {title}\n")
            for spoken, caption in lines:
                f.write(f"  SAY: {spoken}\n  CAP: {caption}\n")
            f.write("\n")
    words = sum(len(s.split()) for _, _, ls in SCENES for s, _ in ls)
    print("spoken words:", words)

    cues, scene_durs, wavs = [], [], []
    t = 0.35
    for si, (name, title, lines) in enumerate(SCENES):
        start = t
        for li, (spoken, caption) in enumerate(lines):
            out = WORK / f"a-{si}-{li}.wav"
            dur = synth(spoken, out)
            wavs.append((out, t, dur))
            # split long captions into <=66-char chunks (max 2 lines), timed by length
            chunks, cur = [], ""
            for w_ in caption.split():
                if len(cur) + len(w_) + 1 > 66 and cur: chunks.append(cur); cur = w_
                else: cur = (cur + " " + w_).strip()
            if cur: chunks.append(cur)
            ct, total = t, sum(len(c) for c in chunks)
            for c in chunks:
                cd = dur * len(c) / total
                cues.append((ct, ct + cd, c)); ct += cd
            t += dur + 0.28
        t += 0.35
        scene_durs.append(t - start)
        print(name, round(scene_durs[-1], 1), "s  cum", round(t, 1))
    total_dur = t + 0.4
    print("TOTAL", round(total_dur, 1), "s")

    # captions.srt + .ass (burned)
    with open(DEMO / "captions.srt", "w") as f:
        for i, (a, b, c) in enumerate(cues, 1):
            f.write(f"{i}\n{ts(a, True)} --> {ts(b, True)}\n{c}\n\n")
    ass = WORK / "captions.ass"
    with open(ass, "w") as f:
        f.write("[Script Info]\nScriptType: v4.00+\nPlayResX: 1920\nPlayResY: 1080\n\n[V4+ Styles]\n")
        f.write("Format: Name, Fontname, Fontsize, PrimaryColour, OutlineColour, BackColour, Bold, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV\n")
        f.write("Style: Cap,DejaVu Sans,44,&H00FFFFFF,&H00000000,&H00000000,-1,1,2,0,2,140,140,34\n\n[Events]\n")
        f.write("Format: Layer, Start, End, Style, Text\n")
        def ts_ass(sec):
            cs = int(round(sec * 100)); h, cs = divmod(cs, 360000)
            m, cs = divmod(cs, 6000); s_, cs = divmod(cs, 100)
            return f"{h}:{m:02d}:{s_:02d}.{cs:02d}"
        for a, b, c in cues:
            f.write(f"Dialogue: 0,{ts_ass(a)},{ts_ass(b)},Cap,{c}\n")

    # audio track: place each wav at its offset over silence
    inputs, filt = [], []
    for i, (out, off, dur) in enumerate(wavs):
        inputs += ["-i", str(out)]
        filt.append(f"[{i}:a]adelay={int(off*1000)}|{int(off*1000)}[a{i}]")
    filt.append("".join(f"[a{i}]" for i in range(len(wavs))) +
                f"amix=inputs={len(wavs)}:normalize=0,apad,atrim=0:{total_dur:.3f},loudnorm=I=-16:TP=-1.5:LRA=11[aout]")
    subprocess.run(["ffmpeg", "-y", "-v", "error", *inputs, "-filter_complex", ";".join(filt),
                    "-map", "[aout]", "-ar", "48000", str(WORK / "audio.wav")], check=True)

    # video: slides with crossfades, burned captions
    inputs = []
    for p, dur in zip(slides, scene_durs):
        inputs += ["-loop", "1", "-t", f"{dur:.3f}", "-i", str(p)]
    inputs += ["-i", str(WORK / "audio.wav")]
    n = len(slides)
    vf = ";".join(f"[{i}:v]fps=15,format=yuv420p[v{i}]" for i in range(n))
    vf += ";" + "".join(f"[v{i}]" for i in range(n)) + f"concat=n={n}:v=1:a=0,ass={ass}[vout]"
    out1080 = DEMO / "demo.mp4"
    subprocess.run(["ffmpeg", "-y", "-v", "error", *inputs, "-filter_complex", vf,
                    "-map", "[vout]", "-map", f"{n}:a", "-c:v", "libx264", "-preset", "veryfast", "-tune", "stillimage",
                    "-crf", "20", "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart",
                    "-t", f"{total_dur:.3f}", str(out1080)], check=True)
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(out1080), "-vf", "scale=1280:720",
                    "-c:v", "libx264", "-preset", "veryfast", "-tune", "stillimage", "-crf", "22", "-c:a", "copy",
                    "-movflags", "+faststart", str(DEMO / "demo-720p.mp4")], check=True)
    # chapter timestamps for the YouTube description
    acc, chapters = 0.35, []
    for (name, title, _), dur in zip(SCENES, scene_durs):
        chapters.append(f"{int(acc//60)}:{int(acc%60):02d} {title}")
        acc += dur
    (WORK / "chapters.txt").write_text("\n".join(chapters))
    print("\n".join(chapters))
    for p in [out1080, DEMO / "demo-720p.mp4"]:
        print(p, p.stat().st_size)

if __name__ == "__main__":
    main()
