# Demo video script (~90 seconds)

Target: 1.5–2 minutes. Tools: QuickTime screen recording (mac built-in) or OBS.
Voiceover: record separately and layer in iMovie, or just type captions onscreen.

---

## 0:00 – 0:10 · Hook

> "Uniswap, but every swap is a coin flip you opt into."

**On screen:** RouletteSwap landing page, mouse hovers over both Safe and Risky toggle buttons.

## 0:10 – 0:30 · The mechanic

> "Pool runs a dynamic fee. The hook lets each swapper pick one of two paths:
>
> Safe — a flat 30 bps fee, every swap.
>
> Risky — five out of six times, you pay just 5 bps. One out of six, you pay 155.
>
> Expected fee is **the same in both modes**. LPs are neutral. Variance moves to whoever opts in."

**On screen:** the fee table from the README (screenshot or animated reveal).

## 0:30 – 0:55 · Safe swap demo

**Actions:**
1. Click **Connect Wallet** → MetaMask popup, confirm.
2. Click **Mint 1000 of each** → wait for confirmation, balances update.
3. Click **Approve router** → confirm.
4. Toggle to **Safe**.
5. Click **🛡️ Safe Swap**.
6. Modal appears: dice flips, "Safe swap — 30 bps".

**Voiceover:** "Safe mode. 30 bps. Predictable. Done."

## 0:55 – 1:30 · Risky swap demo (capture both outcomes)

**Actions:**
1. Toggle to **Risky**.
2. Click **🎰 Risky Swap** — dice flips, "You survived! 5 bps". 🎉
3. **Voiceover:** "Five bps. I just beat the flat fee."
4. Click **🎰 Risky Swap** again, repeat 2-3 times until you hit a bust.
5. On bust: 💀 modal "Bust — 155 bps".
6. **Voiceover:** "Bust. 155 bps. That's the bargain."

**On screen:** click **Share on X** — Twitter compose opens with prefilled tweet. Quickly close (we don't actually post during the recording).

## 1:30 – 1:50 · Wrap

> "Single contract. No oracles. No admin keys. Eight Foundry tests including a 600-trial statistical invariant proving LP economics are identical to a flat-fee pool. Deployed on X Layer testnet."

**On screen:**
- Hook address on OKLink (zoom in)
- GitHub repo URL
- @RouletteSwap X handle

---

## Production checklist

- [ ] Record at 1080p or higher
- [ ] Audio: either clean voiceover or onscreen captions for every section
- [ ] No private keys / seed phrases visible in any frame
- [ ] Browser zoom set to 110-125% for readability
- [ ] Cut anything that adds no info (long pending states, RPC delays — speed those up 2-4x)
- [ ] End frame: title card with hook address + GitHub link, holds for 3 seconds
- [ ] Upload as **unlisted** YouTube video or to Loom. Paste link into README + submission form.

## Backup plan if Risky never busts

If your recording session has bad RNG luck (all 5/5 survives), do 10+ Risky swaps. Statistical expectation: ~1.67 busts per 10. If somehow no bust appears in 15+ tries, your demo is suspicious — re-deploy and check randomness.
