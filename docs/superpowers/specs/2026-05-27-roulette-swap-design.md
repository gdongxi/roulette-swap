# RouletteSwap — Design Spec

**Project**: RouletteSwap — A Uniswap v4 Hook where every swap is a coin flip you opt into.
**Hackathon**: OKX X Layer "Hook the Future"
**Date**: 2026-05-27
**Deadline**: 2026-05-28 23:59 UTC (~36 hours from spec freeze)
**Target prize**: 2nd or 3rd place (3,000 / 1,000 USDT); stretch goal 1st (5,000 USDT)

---

## 1. Pitch

> **"Uniswap, but every swap is a coin flip you opt into."**

Swappers choose between a flat fee (Safe) or a high-variance lottery fee (Risky)
with **identical expected value**. LPs are economically indifferent; swappers
self-select by risk appetite. Every Risky swap is a small spectacle.

## 2. Mechanism & Economics

Pool base fee: **5 bps** (always paid to LP).
Hook adds an additional fee in `beforeSwap` based on a mode flag in `hookData`.

**`hookData` encoding**: `abi.encode(bool risky)` — single boolean. `true` →
Risky mode, `false` (or empty / malformed) → Safe mode. Decoded with
`abi.decode` inside a `try/catch`-equivalent length check; any decode failure
silently falls back to Safe.

| Mode | Probability | Hook fee | Total fee |
|------|-------------|----------|-----------|
| Safe | 100%        | +25 bps  | 30 bps    |
| Risky — survive | 5/6 (~83%) | 0 bps | 5 bps |
| Risky — bust    | 1/6 (~17%) | +150 bps | 155 bps |

**Expected value identity**:
- Safe EV = 30 bps
- Risky EV = 5 + (1/6) × 150 = **30 bps**

LPs are neutral in expectation; risk is redistributed to swappers who opt in.
All hook fees are `donate()`-ed to the pool — no treasury, no dev cut.

## 3. Why this wins on the rubric

| Judge axis | How we score |
|------------|--------------|
| **Innovation** | Opt-in risk routing via `hookData` is genuinely novel — most v4 hooks adjust fee for everyone uniformly. Per-swap risk election is a new primitive. |
| **Market value** | LPs are EV-neutral; pool keeps liquidity. Risk-loving swappers get a new utility; risk-averse swappers see no change. Real product, not just a gimmick. |
| **Completion** | Single contract, no oracles, no governance. Demonstrably finished in 48h. |
| **Demo** | Two-button UI ("Safe Swap" vs "Risky Swap") with dice animation. Risky outcome shareable on Twitter as either win or loss. |

## 4. Architecture

```
┌─────────────────────────────────────────┐
│         Uniswap v4 PoolManager          │
│         (deployed on X Layer)            │
└────────────────┬────────────────────────┘
                 │ callbacks
                 ▼
   ┌──────────────────────────────────────┐
   │         RouletteHook.sol             │
   │  • beforeInitialize  (enforce 5bps)   │
   │  • beforeSwap        (roll, charge)   │
   │  • afterSwap         (donate, emit)   │
   │  state: uint256 _nonce                │
   └──────────────────────────────────────┘
                 │ events
                 ▼
   ┌──────────────────────────────────────┐
   │  Next.js 14 frontend                  │
   │  wagmi v2 + viem + RainbowKit         │
   │  framer-motion (dice animation)       │
   └──────────────────────────────────────┘
```

### Hook permission flags
- `BEFORE_INITIALIZE_FLAG`
- `BEFORE_SWAP_FLAG`
- `AFTER_SWAP_FLAG`
- `BEFORE_SWAP_RETURNS_DELTA_FLAG`

Hook deployment uses `HookMiner` to find a CREATE2 salt whose resulting address
encodes these flag bits in its prefix (standard v4 requirement).

### Dependencies (pinned)
- `Uniswap/v4-core` at a known commit
- `Uniswap/v4-periphery` at a matching commit (provides `BaseHook`, `HookMiner`)
- `foundry-rs/forge-std`
- `transmissions11/solmate` (ERC20 mock)

## 5. Randomness

```solidity
uint256 private _nonce;

function _roll(address swapper) internal returns (uint8 outcome) {
    uint256 seed = uint256(keccak256(abi.encode(
        block.prevrandao,
        block.number,
        swapper,
        ++_nonce
    )));
    outcome = uint8(seed % 6); // 0 = bust, 1..5 = survive
}
```

Acknowledged in README: **production-grade randomness requires VRF / Pyth
Entropy / commit-reveal.** This is a hackathon implementation. Showing this
self-awareness in the README is an evaluation positive, not a negative.

## 6. Error handling

| Condition | Behavior |
|-----------|----------|
| `hookData` empty | Default to Safe mode (no revert) |
| `hookData` malformed | Default to Safe mode (no revert) |
| Pool init with non-5bps base fee | `beforeInitialize` reverts |
| Reentrancy | Relies on PoolManager's existing reentrancy lock; no additional lock |
| `donate()` failure | Bubble up; swap reverts |

No owner, no admin, no upgrades. The only mutable state is the monotonically
increasing `_nonce`.

## 7. Test strategy

**Foundry, ~250 lines of `.t.sol`:**

1. **Unit**
   - `test_SafeMode_Charges25bps`
   - `test_RiskyMode_OutcomeIsZeroOr150bps`
   - `test_HookDataMalformed_DefaultsToSafe`
   - `test_HookDataEmpty_DefaultsToSafe`
   - `test_DonateIncreasesLPPosition`
   - `test_BeforeInitialize_RejectsWrongBaseFee`

2. **Statistical** (fuzz / invariant)
   - 5,000 Risky swaps: mean fee within ±10% of 25 bps
   - Bust frequency within ±5 pp of 1/6

3. **Integration**
   - Deploy → initialize pool → add liquidity → Safe swap → Risky swap → assert
     events emitted with correct (`swapper`, `mode`, `outcome`, `feeBps`) fields
     and LP balances updated accordingly.

4. **Fork test**
   - One end-to-end run against X Layer testnet RPC fork.

**Out of scope**:
- Frontend tests (manual + recorded video)
- Gas optimization
- CI

## 8. Frontend (Next.js 14)

- Single route `/`, no SSR (`export const dynamic = 'force-dynamic'`)
- Sections: connect wallet → pool stats card → Safe/Risky toggle → amount input → swap button → result modal with dice animation
- Connects to X Layer testnet (chain config inlined)
- Listens to `RouletteResult(address swapper, bool risky, uint8 outcome, uint256 amount, uint256 feeBps)` for real-time updates
- "Share on X" button generates pre-filled tweet with outcome

## 9. Deliverables (per OKX submission form)

- [ ] Verified contract addresses (Pool + Hook) on X Layer testnet
- [ ] Dedicated X (Twitter) account for the project
- [ ] 1–3 min demo video walking through Safe → Risky → bust → survive
- [ ] GitHub repo (public) with README + architecture diagram
- [ ] Google Form submission tagging `@XLayerOfficial @Uniswap @flapdotsh`

## 10. Time budget (36h total)

| Block | Hours | Activities |
|-------|-------|-----------|
| Contract + tests | 10 | RouletteHook, mocks, deploy script, Foundry tests |
| X Layer deploy + verify | 2 | HookMiner address grinding, deploy, source verification |
| Frontend | 12 | Next.js scaffold, wallet, swap UI, animations, event subscriptions |
| Demo video + README | 4 | Script, screen recording, polish README, architecture diagram |
| Submission + social | 2 | Create project X account, post launch thread, fill Google Form |
| Buffer | 6 | Bug fixes, polish, contingency |

## 11. Out of scope (YAGNI)

- ❌ Governance / DAO / token
- ❌ Multi-pool aggregation
- ❌ Subgraph / indexer (events + viem watch is sufficient)
- ❌ Mainnet deployment (testnet only)
- ❌ Mobile UI polish
- ❌ i18n
- ❌ Jackpot / cumulative pool (stays focused on the opt-in risk story)
- ❌ Dev fee / treasury cut (all fees go to LP)

## 12. Risks & mitigations

| Risk | Mitigation |
|------|-----------|
| HookMiner address grinding slow | Restrict salt search to 16-bit space; should resolve in < 60s |
| X Layer testnet RPC instability | Cache a fork; have backup RPC URL ready |
| `donate()` semantics misunderstood | Write the donate test FIRST (TDD); verify on local Anvil before deploying |
| 1/6 outcome looks "rigged" to judges | Include statistical test output in README screenshot |
| Frontend wallet integration eats time | Use RainbowKit defaults; do not customize beyond theme color |
| AI judge confused about EV identity | Put the EV table at the top of README; first paragraph |
