# Demo video script (~110 seconds)

Target: ≤ 2 minutes. Tools: QuickTime (Cmd+Shift+5 on Mac) or the Claude in
Chrome `gif_creator` if shipping as a GIF. Voiceover layered in iMovie, or
on-screen subtitles for silent playback.

**Assumes** the user has already minted test tokens and approved the router on
a prior session — those flows are scaffolding, not product, so we don't show
them. (Already done in the live demo wallet.)

---

## 0:00 – 0:08 · Atmosphere & hook

> "Uniswap. But every swap is a coin flip you opt into."

**On screen:**
- Landing page in full glory — gradient backdrop (red/blue/purple/gold/green
  radial blobs), animated 🎰 / 🎲 / 💀 / 🃏 emojis drifting in the background.
- Gradient-clipped **🎰 RouletteSwap** title with glow.
- Tagline: *"Pick your fee. **Or pick your luck.**"* (gold accent)

## 0:08 – 0:25 · The mechanic (read off the EV math card)

> "Pool runs a dynamic fee. The hook gives the swapper a choice:
>
> Safe — a flat 30 bps fee. Same as a normal Uniswap pool.
>
> Risky — five out of six times you pay only 5 bps. One out of six, you pay 155.
>
> Expected cost: thirty basis points. **Both modes**. LPs are mathematically
> neutral. Risk just moves to whoever opts in."

**On screen:**
- Slow zoom or hover over the 3-cell EV card:
  - Safe · 30 bps · 100% chance (cyan)
  - Risky · Survive · 5 bps · 5/6 chance (green)
  - Risky · Bust · 155 bps · 1/6 chance (red)
- Then the formula line: `E[Safe] = E[Risky] = 30 bps · LPs are EV-neutral`.

## 0:25 – 0:35 · Live status — credibility

> "Real contract. Real swap. Live on X Layer testnet right now."

**On screen:**
- Green pulsing 🟢 **Live · on X Layer Testnet** badge.
- Hook address `0x1F85...2088` (clickable link to OKLink).
- Block number ticking up in real time.

## 0:35 – 0:55 · First swap · Safe

**Actions:**
1. Click **Safe** toggle (already default, but click to highlight).
2. Click the gradient **🛡️ Safe Swap** button.
3. MetaMask popup — confirm.
4. ~10s later: dice modal flips in — *"Safe swap — 30 bps"* with 🛡️ shield.
5. **Beat the House scoreboard** updates: Total 1 · Safe 1 · Saved **0 bps**.

> "First swap: Safe. Pays the same 30 as any Uniswap pool. Scoreboard says we
> saved zero — exactly what you'd expect for the baseline."

## 0:55 – 1:30 · Risky run · the story

**Actions:**
1. Toggle to **🎰 Risky** (red button now active).
2. Click **🎰 Risky Swap** → confirm in MetaMask.
3. Result modal: 🎉 *"You survived! 5 bps"* — scoreboard: **+25 bps**.
4. Repeat Risky Swap → again survive → scoreboard **+50 bps · 🔥 2 streak**.
5. Repeat → survive → **+75 bps · 🔥 3**.
6. Repeat → 💀 **Bust 155 bps** — scoreboard: streak collapses to 0, savings
   drop back to **−50 bps** ("you lost").
7. Repeat → survive → climb back to **−25 bps**.

> "Risky. Risky. Risky. Three survives — saved seventy-five bps. Push my luck
> again. Bust. There it is. The hook just collected 155 from me. Scoreboard
> swings into the red. One more — survive. Climbing back. **This is the game.**"

**On screen:** the **Beat the House** card is the camera focus throughout. Each
swap, the "saved" number visibly jumps green or crashes red. Streak counter and
history strip (🛡️🎉🎉🎉💀🎉) tell the story at a glance.

## 1:30 – 1:42 · Polish — bilingual

> "Built for OKX X Layer. Ships bilingual out of the box."

**Actions:**
- Click the **EN / 中** toggle pill in the header.
- Page snaps to Chinese: 挑你的费用 · 或者赌你的运气 · 稳健 · 冒险 · 挑战庄家…
- Click back to EN to confirm it's reversible.

## 1:42 – 1:55 · Wrap

> "Single contract. No oracles. No admin keys. 8 Foundry tests including a
> 600-trial statistical invariant. Live on X Layer."

**On screen (end card, holds for 3 seconds):**
- Hook address: `0x1F85cA21EA2e3FfAC8e3214e5fe2F7B8CA0D2088`
- GitHub: `github.com/<your-handle>/roulette-swap`
- X: `@RouletteSwap`

---

## Production checklist

- [ ] Record at 1080p or higher. Browser zoom 110-125% for readability.
- [ ] Audio: clean voiceover OR captions baked in for every line.
- [ ] No private keys / seed phrases / MetaMask popup contents in any frame.
- [ ] Cut RPC delays. Real-time is ~10-15s per swap; speed those segments 2-3×.
- [ ] Reset scoreboard to zero before recording (`↻ Reset` button) so the
      saved-bps story starts from 0.
- [ ] End card: hook address + GitHub URL + @RouletteSwap, hold 3s.
- [ ] Upload as **unlisted** YouTube video or to Loom. Paste link into README
      + the OKX submission form + the @RouletteSwap pinned tweet.

## If recording with the bundled `assets/demo.gif`

The repository already includes `assets/demo.gif` — a 31-frame ~1.8 MB GIF
captured against the live deployment showing the original three modal results
(Safe 30 bps → Survive 5 bps → Bust 155 bps).

That GIF predates the cyberpunk background, the EV math card, the scoreboard,
and the bilingual toggle. **For final submission, re-record using the script
above** so the demo reflects the full polish. The bundled GIF is fine as a
README inline preview, but the OKX submission should reference the newer
version.

## Backup plan if Risky never busts (or always busts)

Statistical expectation: 1 bust per 6 Risky swaps. If you record 15+ Risky
swaps and see zero busts or all busts, randomness is biased — debug before
shipping. (We saw both outcomes within the first 3 Risky swaps during the
earlier session, so this is unlikely to be a real problem.)
