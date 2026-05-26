# RouletteSwap Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship a Uniswap v4 hook called RouletteSwap to X Layer testnet where swappers choose Safe (flat 30bps fee) or Risky (5/6 chance of 5bps, 1/6 chance of 155bps) with identical expected value, plus a Next.js demo frontend, in 36 hours for OKX's "Hook the Future" hackathon.

**Architecture:** A single `RouletteHook.sol` contract leverages v4's native dynamic-fee mechanism — the pool is initialized with `DYNAMIC_FEE_FLAG`, and on every swap the hook returns an LP-fee override via `beforeSwap`'s third return value. The fee value depends on a `bool risky` decoded from `hookData`. Pseudo-randomness comes from `keccak256(prevrandao, blocknumber, swapper, ++nonce) % 6`. A Next.js 14 + wagmi v2 frontend exposes a two-button (Safe / Risky) swap UI with a `framer-motion` dice animation driven by the `RouletteResult` event.

**Tech Stack:** Foundry, Solidity ^0.8.26, Uniswap v4 (`v4-core` + `v4-periphery`), Next.js 14 (App Router), wagmi v2, viem, RainbowKit, framer-motion, TypeScript. Deploy target: X Layer testnet (chain id 1952, RPC `https://testrpc.xlayer.tech`).

**Spec:** `docs/superpowers/specs/2026-05-27-roulette-swap-design.md`

---

## Repo layout (created across tasks)

```
contracts/
  foundry.toml
  remappings.txt
  lib/                       # forge installed deps (git submodules)
  src/
    RouletteHook.sol
    mocks/MockERC20.sol
  test/
    RouletteHook.t.sol
    utils/HookDeployer.sol   # test helper to mine + deploy
  script/
    Deploy.s.sol             # deploys hook + tokens + pool + seeds liquidity
frontend/
  package.json
  next.config.mjs
  tsconfig.json
  src/
    app/
      layout.tsx
      page.tsx
      providers.tsx
    components/
      SwapPanel.tsx
      ResultModal.tsx
      Dice.tsx
      PoolStats.tsx
    lib/
      chains.ts              # X Layer testnet definition
      wagmi.ts                # wagmi config
      contracts.ts            # addresses + ABI imports
      hookData.ts             # encode/decode Safe vs Risky
    abi/
      RouletteHook.json       # copied from forge build out
      MockERC20.json
README.md
demo-script.md
```

---

## Phase A — Contracts (target: 10h)

### Task A0: Initialize repo and Foundry workspace

**Files:**
- Create: `contracts/foundry.toml`
- Create: `contracts/remappings.txt`
- Create: `.gitignore`
- Modify: `README.md` (placeholder)

- [ ] **Step 1: Initialize git (already done in brainstorming) and create gitignore**

```bash
cd /Users/nangua/Desktop/OKX黑客松
cat > .gitignore <<'EOF'
# Foundry
contracts/out/
contracts/cache/
contracts/broadcast/
contracts/lib/
# Next.js
frontend/.next/
frontend/node_modules/
frontend/out/
# Misc
.DS_Store
.env
.env.local
.env.*.local
*.log
EOF
```

- [ ] **Step 2: Scaffold contracts directory with forge init**

```bash
mkdir -p contracts && cd contracts
forge init --no-commit --no-git --force .
rm -rf src/Counter.sol test/Counter.t.sol script/Counter.s.sol
```

- [ ] **Step 3: Install Uniswap v4 + deps as git submodules (pinned)**

```bash
cd /Users/nangua/Desktop/OKX黑客松/contracts
forge install --no-commit \
  Uniswap/v4-core@main \
  Uniswap/v4-periphery@main \
  transmissions11/solmate@v7 \
  foundry-rs/forge-std
# After install, pin v4-core and v4-periphery to a single commit each so
# upgrades don't break us mid-hackathon. Record the commit SHA in README.
cd lib/v4-core && git rev-parse HEAD > /tmp/v4-core.sha && cd ../..
cd lib/v4-periphery && git rev-parse HEAD > /tmp/v4-periphery.sha && cd ../..
echo "v4-core $(cat /tmp/v4-core.sha)"
echo "v4-periphery $(cat /tmp/v4-periphery.sha)"
```

- [ ] **Step 4: Write `contracts/foundry.toml`**

```toml
[profile.default]
src = "src"
out = "out"
libs = ["lib"]
test = "test"
script = "script"
solc_version = "0.8.26"
optimizer = true
optimizer_runs = 200
via_ir = true
evm_version = "cancun"
fs_permissions = [{ access = "read-write", path = "./" }]

[fmt]
line_length = 120
tab_width = 4
bracket_spacing = false
```

- [ ] **Step 5: Write `contracts/remappings.txt`**

```
forge-std/=lib/forge-std/src/
v4-core/=lib/v4-core/
v4-periphery/=lib/v4-periphery/
solmate/=lib/solmate/src/
```

- [ ] **Step 6: Verify forge builds the empty repo**

```bash
cd /Users/nangua/Desktop/OKX黑客松/contracts && forge build
```
Expected: `Compiler run successful! No source files in src.` or similar, no errors.

- [ ] **Step 7: Commit**

```bash
cd /Users/nangua/Desktop/OKX黑客松
git add .gitignore contracts/foundry.toml contracts/remappings.txt contracts/.gitmodules contracts/lib
git commit -m "chore: foundry workspace with pinned v4-core, v4-periphery, solmate"
```

---

### Task A1: Reference-read v4-periphery hook examples

Before writing our hook, read the existing example hooks to learn the actual `BaseHook` API surface, dynamic-fee constants, and event patterns. This is **non-negotiable** — guessing the API surface for v4 is how 48h hackathon attempts die.

- [ ] **Step 1: Read v4-periphery's BaseHook**

```bash
cat /Users/nangua/Desktop/OKX黑客松/contracts/lib/v4-periphery/src/utils/BaseHook.sol
```
Note the exact function names of overridable internal hooks (e.g. `_beforeSwap` vs `beforeSwap`), constructor signature, and `getHookPermissions()` shape.

- [ ] **Step 2: Find and read example hooks**

```bash
find /Users/nangua/Desktop/OKX黑客松/contracts/lib/v4-periphery/src -name "*.sol" | xargs grep -l "DYNAMIC_FEE\|OVERRIDE_FEE\|beforeSwap" | head -10
```
Read at least one example that uses **dynamic LP fee override** (search for `LPFeeLibrary` usages). Record:
- The exact constant name for the dynamic fee flag (likely `LPFeeLibrary.DYNAMIC_FEE_FLAG = 0x800000`)
- The exact constant name and value for the per-swap override flag (likely `LPFeeLibrary.OVERRIDE_FEE_FLAG = 0x400000`)
- Whether the override fee returned from `_beforeSwap` needs to be OR'd with the override flag, or whether the flag is implicit

- [ ] **Step 3: Read Hooks library to confirm permission flag names**

```bash
cat /Users/nangua/Desktop/OKX黑客松/contracts/lib/v4-core/src/libraries/Hooks.sol | head -120
```
Confirm the `Hooks.Permissions` struct field names match what we plan to set: `beforeInitialize`, `beforeSwap`, `afterSwap`, `beforeSwapReturnDelta`.

- [ ] **Step 4: Read HookMiner from v4-periphery (used in deploy script later)**

```bash
find /Users/nangua/Desktop/OKX黑客松/contracts/lib/v4-periphery -name "HookMiner.sol" -exec cat {} \;
```
Note the function signature for `find(deployer, flags, creationCode, constructorArgs)`.

- [ ] **Step 5: Record findings**

Append findings to `contracts/NOTES.md`:

```bash
cat > /Users/nangua/Desktop/OKX黑客松/contracts/NOTES.md <<'EOF'
# v4 API findings (record exact symbols from lib/ reads)

## LPFeeLibrary
- DYNAMIC_FEE_FLAG: <fill in>
- OVERRIDE_FEE_FLAG (or equivalent): <fill in>
- Fee unit: pips (1 pip = 0.0001%); 1 bp = 100 pips

## BaseHook
- Overridable internals: <fill in list>
- Constructor: <fill in>

## Hooks.Permissions field names used
- beforeInitialize, beforeSwap, afterSwap, beforeSwapReturnDelta

## HookMiner.find signature
- <fill in>
EOF
```
Fill in the `<fill in>` lines with what you read.

- [ ] **Step 6: Commit notes**

```bash
cd /Users/nangua/Desktop/OKX黑客松
git add contracts/NOTES.md
git commit -m "docs: record v4 API surface findings"
```

---

### Task A2: Mock ERC20 for tests and demo

**Files:**
- Create: `contracts/src/mocks/MockERC20.sol`

- [ ] **Step 1: Write `contracts/src/mocks/MockERC20.sol`**

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {ERC20} from "solmate/tokens/ERC20.sol";

contract MockERC20 is ERC20 {
    constructor(string memory name_, string memory symbol_, uint8 decimals_)
        ERC20(name_, symbol_, decimals_)
    {}

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }
}
```

- [ ] **Step 2: Build to verify**

```bash
cd /Users/nangua/Desktop/OKX黑客松/contracts && forge build
```
Expected: clean compile.

- [ ] **Step 3: Commit**

```bash
cd /Users/nangua/Desktop/OKX黑客松
git add contracts/src/mocks/MockERC20.sol
git commit -m "feat(contracts): mock ERC20 for tests and demo"
```

---

### Task A3: RouletteHook skeleton with permissions & constants

**Files:**
- Create: `contracts/src/RouletteHook.sol`

- [ ] **Step 1: Write skeleton**

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {BaseHook} from "v4-periphery/src/utils/BaseHook.sol";
import {Hooks} from "v4-core/src/libraries/Hooks.sol";
import {LPFeeLibrary} from "v4-core/src/libraries/LPFeeLibrary.sol";
import {IPoolManager} from "v4-core/src/interfaces/IPoolManager.sol";
import {PoolKey} from "v4-core/src/types/PoolKey.sol";
import {PoolId, PoolIdLibrary} from "v4-core/src/types/PoolId.sol";
import {BeforeSwapDelta, BeforeSwapDeltaLibrary} from "v4-core/src/types/BeforeSwapDelta.sol";

/// @title RouletteHook — opt-in risk routing for Uniswap v4 swaps.
/// @notice Swappers choose Safe (flat 30 bps) or Risky (5/6 of 5 bps, 1/6 of 155 bps).
///         Expected value is identical (30 bps) in both modes. LPs neutral.
contract RouletteHook is BaseHook {
    using PoolIdLibrary for PoolKey;
    using LPFeeLibrary for uint24;

    // Fee values returned to PoolManager as LP fee override (in pips).
    uint24 internal constant FEE_SAFE_PIPS  = 3_000;  // 30 bps
    uint24 internal constant FEE_SURVIVE_PIPS = 500;  // 5 bps
    uint24 internal constant FEE_BUST_PIPS  = 15_500; // 155 bps
    uint256 internal constant ROLL_RANGE = 6;
    uint256 internal constant BUST_OUTCOME = 0;

    uint256 private _nonce;

    event RouletteResult(
        address indexed swapper,
        PoolId indexed poolId,
        bool risky,
        bool bust,
        int256 amountSpecified,
        uint24 feePips
    );

    constructor(IPoolManager _poolManager) BaseHook(_poolManager) {}

    function getHookPermissions() public pure override returns (Hooks.Permissions memory) {
        return Hooks.Permissions({
            beforeInitialize: true,
            afterInitialize: false,
            beforeAddLiquidity: false,
            afterAddLiquidity: false,
            beforeRemoveLiquidity: false,
            afterRemoveLiquidity: false,
            beforeSwap: true,
            afterSwap: false,
            beforeDonate: false,
            afterDonate: false,
            beforeSwapReturnDelta: true,
            afterSwapReturnDelta: false,
            afterAddLiquidityReturnDelta: false,
            afterRemoveLiquidityReturnDelta: false
        });
    }
}
```

- [ ] **Step 2: Verify it compiles**

```bash
cd /Users/nangua/Desktop/OKX黑客松/contracts && forge build
```
Expected: `Compiler run successful!`

If a symbol (e.g. `LPFeeLibrary`) does not exist at the expected path, search and fix:
```bash
find lib -name "LPFeeLibrary*.sol"
```

- [ ] **Step 3: Commit**

```bash
cd /Users/nangua/Desktop/OKX黑客松
git add contracts/src/RouletteHook.sol
git commit -m "feat(contracts): RouletteHook skeleton with permissions"
```

---

### Task A4: Test harness — deploy helper that mines hook address

v4 hooks must be deployed to addresses whose lower 14 bits encode the permission flags. Tests need a helper that mines a salt and CREATE2-deploys the hook.

**Files:**
- Create: `contracts/test/utils/HookDeployer.sol`

- [ ] **Step 1: Check whether v4-periphery already ships a test helper**

```bash
grep -r "HookMiner" /Users/nangua/Desktop/OKX黑客松/contracts/lib/v4-periphery/src/utils/ -l
```
If it ships `HookMiner.find`, our helper just wraps it. If not, we need a minimal miner.

- [ ] **Step 2: Write the helper**

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {Hooks} from "v4-core/src/libraries/Hooks.sol";
import {HookMiner} from "v4-periphery/src/utils/HookMiner.sol";
import {IPoolManager} from "v4-core/src/interfaces/IPoolManager.sol";
import {RouletteHook} from "../../src/RouletteHook.sol";

library HookDeployer {
    /// @notice Mines a salt and deploys RouletteHook at a permission-encoded address.
    function deploy(address create2Factory, IPoolManager pm) internal returns (RouletteHook hook) {
        uint160 flags = uint160(
            Hooks.BEFORE_INITIALIZE_FLAG |
            Hooks.BEFORE_SWAP_FLAG |
            Hooks.BEFORE_SWAP_RETURNS_DELTA_FLAG
        );

        (address expected, bytes32 salt) = HookMiner.find(
            create2Factory,
            flags,
            type(RouletteHook).creationCode,
            abi.encode(pm)
        );

        hook = new RouletteHook{salt: salt}(pm);
        require(address(hook) == expected, "HookDeployer: address mismatch");
    }
}
```

If the constant names from `Hooks` library don't match (e.g., it might be `BEFORE_SWAP_RETURNS_DELTA_FLAG` or `BEFORE_SWAP_RETURN_DELTA_FLAG`), grep and fix:
```bash
grep -E "BEFORE_SWAP|BEFORE_INITIALIZE" /Users/nangua/Desktop/OKX黑客松/contracts/lib/v4-core/src/libraries/Hooks.sol
```

- [ ] **Step 3: Build**

```bash
cd /Users/nangua/Desktop/OKX黑客松/contracts && forge build
```
Fix any symbol mismatches.

- [ ] **Step 4: Commit**

```bash
cd /Users/nangua/Desktop/OKX黑客松
git add contracts/test/utils/HookDeployer.sol
git commit -m "test(contracts): HookDeployer helper that mines + CREATE2-deploys hook"
```

---

### Task A5: First test — `_beforeInitialize` rejects wrong base fee (RED)

This test must fail first; we have no `_beforeInitialize` yet.

**Files:**
- Create: `contracts/test/RouletteHook.t.sol`

- [ ] **Step 1: Write failing test**

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {Test} from "forge-std/Test.sol";
import {Deployers} from "v4-core/test/utils/Deployers.sol";
import {LPFeeLibrary} from "v4-core/src/libraries/LPFeeLibrary.sol";
import {PoolKey} from "v4-core/src/types/PoolKey.sol";
import {Currency} from "v4-core/src/types/Currency.sol";
import {IHooks} from "v4-core/src/interfaces/IHooks.sol";
import {RouletteHook} from "../src/RouletteHook.sol";
import {HookDeployer} from "./utils/HookDeployer.sol";

contract RouletteHookTest is Test, Deployers {
    RouletteHook internal hook;

    function setUp() public {
        deployFreshManagerAndRouters();    // from Deployers
        deployMintAndApprove2Currencies(); // from Deployers, gives us currency0/currency1
        hook = HookDeployer.deploy(address(this), manager);
    }

    /// Pool must be initialized with DYNAMIC_FEE_FLAG so the hook can override per-swap.
    function test_BeforeInitialize_RejectsStaticFee() public {
        PoolKey memory badKey = PoolKey({
            currency0: currency0,
            currency1: currency1,
            fee: 3000,                 // static fee, not allowed
            tickSpacing: 60,
            hooks: IHooks(address(hook))
        });
        vm.expectRevert(bytes("DYNAMIC_FEE_REQUIRED"));
        manager.initialize(badKey, 79228162514264337593543950336); // SQRT_1
    }

    function test_BeforeInitialize_AcceptsDynamicFee() public {
        PoolKey memory goodKey = PoolKey({
            currency0: currency0,
            currency1: currency1,
            fee: LPFeeLibrary.DYNAMIC_FEE_FLAG,
            tickSpacing: 60,
            hooks: IHooks(address(hook))
        });
        manager.initialize(goodKey, 79228162514264337593543950336);
    }
}
```

If `Deployers` is in a different path, find it:
```bash
find /Users/nangua/Desktop/OKX黑客松/contracts/lib/v4-core -name "Deployers.sol"
```
And update the import. Same for `SQRT_1`-style constants — if the literal pricing initial value differs in this v4 commit, copy whatever `Deployers` itself uses (see its existing tests).

- [ ] **Step 2: Run; expect failure**

```bash
cd /Users/nangua/Desktop/OKX黑客松/contracts && forge test --match-test test_BeforeInitialize -vv
```
Expected: tests fail (or compile fails) because `_beforeInitialize` is not implemented yet.

- [ ] **Step 3: Commit the red test**

```bash
cd /Users/nangua/Desktop/OKX黑客松
git add contracts/test/RouletteHook.t.sol
git commit -m "test(contracts): RED — beforeInitialize fee gating"
```

---

### Task A6: Implement `_beforeInitialize` (GREEN)

**Files:**
- Modify: `contracts/src/RouletteHook.sol`

- [ ] **Step 1: Add `_beforeInitialize` to `RouletteHook`**

Insert below the constructor:

```solidity
function _beforeInitialize(address, PoolKey calldata key, uint160)
    internal
    pure
    override
    returns (bytes4)
{
    require(key.fee == LPFeeLibrary.DYNAMIC_FEE_FLAG, "DYNAMIC_FEE_REQUIRED");
    return BaseHook.beforeInitialize.selector;
}
```

If `BaseHook` exposes `beforeInitialize` rather than `_beforeInitialize`, swap to that name. Confirm from your Task A1 notes.

- [ ] **Step 2: Run tests; expect GREEN**

```bash
cd /Users/nangua/Desktop/OKX黑客松/contracts && forge test --match-test test_BeforeInitialize -vv
```
Expected: both tests pass.

- [ ] **Step 3: Commit**

```bash
cd /Users/nangua/Desktop/OKX黑客松
git add contracts/src/RouletteHook.sol
git commit -m "feat(contracts): GREEN — beforeInitialize enforces dynamic fee"
```

---

### Task A7: Add swap router & test "Safe mode charges 30 bps" (RED)

**Files:**
- Modify: `contracts/test/RouletteHook.t.sol`

- [ ] **Step 1: Extend test to perform swaps**

Add to the test contract (above the existing tests):

```solidity
import {PoolSwapTest} from "v4-core/src/test/PoolSwapTest.sol";
import {IPoolManager} from "v4-core/src/interfaces/IPoolManager.sol";
import {TickMath} from "v4-core/src/libraries/TickMath.sol";

PoolKey internal pk;

function _initPool() internal {
    pk = PoolKey({
        currency0: currency0,
        currency1: currency1,
        fee: LPFeeLibrary.DYNAMIC_FEE_FLAG,
        tickSpacing: 60,
        hooks: IHooks(address(hook))
    });
    manager.initialize(pk, 79228162514264337593543950336);
    // Add liquidity via Deployers-provided modifyLiquidityRouter
    modifyLiquidityRouter.modifyLiquidity(
        pk,
        IPoolManager.ModifyLiquidityParams({
            tickLower: -120,
            tickUpper: 120,
            liquidityDelta: 1e18,
            salt: bytes32(0)
        }),
        ""
    );
}

function test_SafeMode_Charges30bps() public {
    _initPool();
    bytes memory hookData = abi.encode(false); // safe

    IPoolManager.SwapParams memory params = IPoolManager.SwapParams({
        zeroForOne: true,
        amountSpecified: -1e15, // exact-input 0.001
        sqrtPriceLimitX96: TickMath.MIN_SQRT_PRICE + 1
    });

    vm.recordLogs();
    swapRouter.swap(pk, params, PoolSwapTest.TestSettings(false, false), hookData);
    Vm.Log[] memory logs = vm.getRecordedLogs();

    // Find the RouletteResult log; assert feePips == 3000
    bool found;
    for (uint i = 0; i < logs.length; i++) {
        if (logs[i].topics[0] == keccak256("RouletteResult(address,bytes32,bool,bool,int256,uint24)")) {
            (, , int256 amt, uint24 feePips) = abi.decode(logs[i].data, (bool, bool, int256, uint24));
            assertEq(feePips, 3000, "Safe mode must be 30 bps (3000 pips)");
            assertEq(amt, -1e15);
            found = true;
        }
    }
    assertTrue(found, "RouletteResult not emitted");
}
```

If `Deployers` does not expose `modifyLiquidityRouter` or `swapRouter` by those names, grep:
```bash
grep -E "swapRouter|modifyLiquidityRouter|deployFreshManagerAndRouters" /Users/nangua/Desktop/OKX黑客松/contracts/lib/v4-core/test/utils/Deployers.sol | head -10
```
and adapt the variable names.

- [ ] **Step 2: Run; expect failure**

```bash
cd /Users/nangua/Desktop/OKX黑客松/contracts && forge test --match-test test_SafeMode_Charges30bps -vv
```
Expected: fails because `_beforeSwap` not implemented.

- [ ] **Step 3: Commit**

```bash
cd /Users/nangua/Desktop/OKX黑客松
git add contracts/test/RouletteHook.t.sol
git commit -m "test(contracts): RED — Safe mode swap fee assertion"
```

---

### Task A8: Implement `_beforeSwap` Safe branch (GREEN)

**Files:**
- Modify: `contracts/src/RouletteHook.sol`

- [ ] **Step 1: Implement the Safe path first, with hookData decoding**

Append to `RouletteHook`:

```solidity
function _decodeRisky(bytes calldata hookData) internal pure returns (bool risky) {
    if (hookData.length != 32) return false;
    risky = abi.decode(hookData, (bool));
}

function _beforeSwap(
    address sender,
    PoolKey calldata key,
    IPoolManager.SwapParams calldata params,
    bytes calldata hookData
) internal override returns (bytes4, BeforeSwapDelta, uint24) {
    bool risky = _decodeRisky(hookData);
    bool bust = false;
    uint24 feePips;

    if (risky) {
        // Placeholder until A10: treat as if survive
        feePips = FEE_SURVIVE_PIPS;
    } else {
        feePips = FEE_SAFE_PIPS;
    }

    emit RouletteResult(sender, key.toId(), risky, bust, params.amountSpecified, feePips);

    return (
        BaseHook.beforeSwap.selector,
        BeforeSwapDeltaLibrary.ZERO_DELTA,
        feePips | LPFeeLibrary.OVERRIDE_FEE_FLAG
    );
}
```

If the override flag has a different name (e.g. `LPFeeLibrary.OVERRIDE_FEE_FLAG` vs `OVERRIDE_FEE_FLAG` as free constant vs requires `| 0x400000` literal), use exactly what you recorded in `NOTES.md` from Task A1. If your v4 commit returns the fee without an override flag, drop the OR.

- [ ] **Step 2: Run; expect GREEN**

```bash
cd /Users/nangua/Desktop/OKX黑客松/contracts && forge test --match-test test_SafeMode_Charges30bps -vv
```
Expected: pass.

- [ ] **Step 3: Commit**

```bash
cd /Users/nangua/Desktop/OKX黑客松
git add contracts/src/RouletteHook.sol
git commit -m "feat(contracts): GREEN — beforeSwap Safe path returns 30bps override"
```

---

### Task A9: Test "hookData empty / malformed defaults to Safe" (both RED then GREEN — already GREEN from A8)

**Files:**
- Modify: `contracts/test/RouletteHook.t.sol`

- [ ] **Step 1: Add tests**

```solidity
function test_HookData_EmptyDefaultsToSafe() public {
    _initPool();
    _expectFeePips("", 3000);
}

function test_HookData_MalformedDefaultsToSafe() public {
    _initPool();
    _expectFeePips(hex"deadbeef", 3000); // 4 bytes, not 32
}

function _expectFeePips(bytes memory hookData, uint24 expected) internal {
    IPoolManager.SwapParams memory params = IPoolManager.SwapParams({
        zeroForOne: true,
        amountSpecified: -1e15,
        sqrtPriceLimitX96: TickMath.MIN_SQRT_PRICE + 1
    });
    vm.recordLogs();
    swapRouter.swap(pk, params, PoolSwapTest.TestSettings(false, false), hookData);
    Vm.Log[] memory logs = vm.getRecordedLogs();
    for (uint i = 0; i < logs.length; i++) {
        if (logs[i].topics[0] == keccak256("RouletteResult(address,bytes32,bool,bool,int256,uint24)")) {
            (, , , uint24 feePips) = abi.decode(logs[i].data, (bool, bool, int256, uint24));
            assertEq(feePips, expected);
            return;
        }
    }
    fail("no RouletteResult event");
}
```

- [ ] **Step 2: Run; expect GREEN immediately** (A8's decoder already handles this)

```bash
cd /Users/nangua/Desktop/OKX黑客松/contracts && forge test --match-test test_HookData -vv
```
Expected: both tests pass.

- [ ] **Step 3: Commit**

```bash
cd /Users/nangua/Desktop/OKX黑客松
git add contracts/test/RouletteHook.t.sol
git commit -m "test(contracts): hookData empty and malformed default to Safe"
```

---

### Task A10: Test "Risky mode emits 500 or 15500 pips" (RED), then implement roll (GREEN)

**Files:**
- Modify: `contracts/test/RouletteHook.t.sol`
- Modify: `contracts/src/RouletteHook.sol`

- [ ] **Step 1: Add the test (will fail because Risky currently always returns 500)**

```solidity
function test_RiskyMode_ProducesBothOutcomes() public {
    _initPool();
    bytes memory hookData = abi.encode(true);

    uint256 surviveCount;
    uint256 bustCount;

    for (uint256 i = 0; i < 60; i++) {
        // Move forward in chain state to vary entropy
        vm.roll(block.number + 1);
        vm.prevrandao(bytes32(i + 1));

        IPoolManager.SwapParams memory params = IPoolManager.SwapParams({
            zeroForOne: true,
            amountSpecified: -1e12,
            sqrtPriceLimitX96: TickMath.MIN_SQRT_PRICE + 1
        });
        vm.recordLogs();
        swapRouter.swap(pk, params, PoolSwapTest.TestSettings(false, false), hookData);
        Vm.Log[] memory logs = vm.getRecordedLogs();
        for (uint j = 0; j < logs.length; j++) {
            if (logs[j].topics[0] == keccak256("RouletteResult(address,bytes32,bool,bool,int256,uint24)")) {
                (, bool bust, , uint24 feePips) = abi.decode(logs[j].data, (bool, bool, int256, uint24));
                if (bust) {
                    assertEq(feePips, 15500, "bust must be 155 bps");
                    bustCount++;
                } else {
                    assertEq(feePips, 500, "survive must be 5 bps");
                    surviveCount++;
                }
            }
        }
    }

    assertGt(bustCount, 0, "expected at least one bust in 60 rolls");
    assertGt(surviveCount, 0, "expected at least one survive in 60 rolls");
}
```

- [ ] **Step 2: Run; expect failure**

```bash
cd /Users/nangua/Desktop/OKX黑客松/contracts && forge test --match-test test_RiskyMode_ProducesBothOutcomes -vv
```
Expected: fails (every roll returns 500).

- [ ] **Step 3: Replace the Risky placeholder in `_beforeSwap`**

In `RouletteHook.sol`, change the Risky branch:

```solidity
if (risky) {
    if (_roll(sender) == BUST_OUTCOME) {
        feePips = FEE_BUST_PIPS;
        bust = true;
    } else {
        feePips = FEE_SURVIVE_PIPS;
    }
}
```

And add:

```solidity
function _roll(address swapper) internal returns (uint256 outcome) {
    unchecked { ++_nonce; }
    outcome = uint256(keccak256(abi.encode(
        block.prevrandao,
        block.number,
        swapper,
        _nonce
    ))) % ROLL_RANGE;
}
```

- [ ] **Step 4: Run; expect GREEN**

```bash
cd /Users/nangua/Desktop/OKX黑客松/contracts && forge test --match-test test_RiskyMode_ProducesBothOutcomes -vv
```
Expected: pass with both `bustCount > 0` and `surviveCount > 0`.

- [ ] **Step 5: Commit**

```bash
cd /Users/nangua/Desktop/OKX黑客松
git add contracts/src/RouletteHook.sol contracts/test/RouletteHook.t.sol
git commit -m "feat(contracts): Risky mode randomized outcome via prevrandao+nonce"
```

---

### Task A11: Statistical invariant — Risky EV ≈ Safe EV

**Files:**
- Modify: `contracts/test/RouletteHook.t.sol`

- [ ] **Step 1: Write the statistical test**

```solidity
function test_RiskyEV_ApproxEqualsSafe() public {
    _initPool();
    bytes memory hookData = abi.encode(true);
    uint256 trials = 1200; // multiple of 6
    uint256 totalPips;
    uint256 bustCount;

    for (uint256 i = 0; i < trials; i++) {
        vm.roll(block.number + 1);
        vm.prevrandao(bytes32(uint256(keccak256(abi.encode(i)))));

        IPoolManager.SwapParams memory params = IPoolManager.SwapParams({
            zeroForOne: i % 2 == 0,
            amountSpecified: -1e10,
            sqrtPriceLimitX96: i % 2 == 0
                ? TickMath.MIN_SQRT_PRICE + 1
                : TickMath.MAX_SQRT_PRICE - 1
        });
        vm.recordLogs();
        swapRouter.swap(pk, params, PoolSwapTest.TestSettings(false, false), hookData);
        Vm.Log[] memory logs = vm.getRecordedLogs();
        for (uint j = 0; j < logs.length; j++) {
            if (logs[j].topics[0] == keccak256("RouletteResult(address,bytes32,bool,bool,int256,uint24)")) {
                (, bool bust, , uint24 feePips) = abi.decode(logs[j].data, (bool, bool, int256, uint24));
                totalPips += feePips;
                if (bust) bustCount++;
            }
        }
    }

    // Expected average pips = 3000 (== Safe). Allow ±15% tolerance for 1200 trials.
    uint256 avg = totalPips / trials;
    assertGt(avg, 3000 * 85 / 100, "Risky avg below tolerance");
    assertLt(avg, 3000 * 115 / 100, "Risky avg above tolerance");

    // Expected bust frequency ~ 1/6 ≈ 200; allow ±25%
    assertGt(bustCount, 150);
    assertLt(bustCount, 250);
}
```

- [ ] **Step 2: Run; expect GREEN**

```bash
cd /Users/nangua/Desktop/OKX黑客松/contracts && forge test --match-test test_RiskyEV_ApproxEqualsSafe -vv
```
If it occasionally fails on tolerance, widen ranges (this is statistical). If it always fails — randomness is biased and needs investigation.

- [ ] **Step 3: Commit**

```bash
cd /Users/nangua/Desktop/OKX黑客松
git add contracts/test/RouletteHook.t.sol
git commit -m "test(contracts): statistical EV-identity invariant"
```

---

### Task A12: Test "LP receives the fees" (integration)

**Files:**
- Modify: `contracts/test/RouletteHook.t.sol`

- [ ] **Step 1: Write LP fee-accrual test**

```solidity
function test_LPReceivesFees() public {
    _initPool();

    // Snapshot LP balance via removeLiquidity of 0 (returns accumulated fees)
    // Or simpler: do many swaps and remove liquidity; assert non-zero tokens out.
    uint256 swaps = 100;
    for (uint256 i = 0; i < swaps; i++) {
        vm.roll(block.number + 1);
        IPoolManager.SwapParams memory p = IPoolManager.SwapParams({
            zeroForOne: true,
            amountSpecified: -1e14,
            sqrtPriceLimitX96: TickMath.MIN_SQRT_PRICE + 1
        });
        swapRouter.swap(pk, p, PoolSwapTest.TestSettings(false, false), abi.encode(false));
    }

    // Take fees by modifying liquidity by 0 delta
    BalanceDelta delta = modifyLiquidityRouter.modifyLiquidity(
        pk,
        IPoolManager.ModifyLiquidityParams({
            tickLower: -120,
            tickUpper: 120,
            liquidityDelta: 0,
            salt: bytes32(0)
        }),
        ""
    );
    // Either currency0 or currency1 owed back must be > 0
    assertTrue(delta.amount0() > 0 || delta.amount1() > 0, "no LP fees accrued");
}
```

Add the missing `BalanceDelta` import:
```solidity
import {BalanceDelta} from "v4-core/src/types/BalanceDelta.sol";
```

- [ ] **Step 2: Run; expect GREEN**

```bash
cd /Users/nangua/Desktop/OKX黑客松/contracts && forge test --match-test test_LPReceivesFees -vv
```

- [ ] **Step 3: Commit**

```bash
cd /Users/nangua/Desktop/OKX黑客松
git add contracts/test/RouletteHook.t.sol
git commit -m "test(contracts): LP accrues fees from hook-overridden swaps"
```

---

### Task A13: Run the full suite, fix any regressions

- [ ] **Step 1: Full run with gas report**

```bash
cd /Users/nangua/Desktop/OKX黑客松/contracts && forge test -vv --gas-report
```
Expected: all tests pass.

- [ ] **Step 2: Fix any failures** — do not move on until all green.

- [ ] **Step 3: Save the gas report**

```bash
cd /Users/nangua/Desktop/OKX黑客松/contracts && forge test --gas-report 2>&1 | tee /Users/nangua/Desktop/OKX黑客松/contracts/gas-report.txt
git add gas-report.txt && cd .. && git commit -m "test: full suite green, gas report attached"
```

---

### Task A14: Deploy script for X Layer testnet

**Files:**
- Create: `contracts/script/Deploy.s.sol`
- Create: `.env.example`

- [ ] **Step 1: Write `Deploy.s.sol`**

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {Script, console2} from "forge-std/Script.sol";
import {IPoolManager} from "v4-core/src/interfaces/IPoolManager.sol";
import {LPFeeLibrary} from "v4-core/src/libraries/LPFeeLibrary.sol";
import {PoolKey} from "v4-core/src/types/PoolKey.sol";
import {IHooks} from "v4-core/src/interfaces/IHooks.sol";
import {Currency, CurrencyLibrary} from "v4-core/src/types/Currency.sol";
import {MockERC20} from "../src/mocks/MockERC20.sol";
import {RouletteHook} from "../src/RouletteHook.sol";
import {HookDeployer} from "../test/utils/HookDeployer.sol";

contract Deploy is Script {
    // X Layer testnet PoolManager — fill in from official X Layer / Uniswap deployments page.
    // If not yet deployed there, deploy our own copy first; record address in README.
    address constant POOL_MANAGER = address(0); // TODO before run: set X Layer PoolManager

    function run() external {
        require(POOL_MANAGER != address(0), "set POOL_MANAGER");
        uint256 pk = vm.envUint("PRIVATE_KEY");
        vm.startBroadcast(pk);

        IPoolManager pm = IPoolManager(POOL_MANAGER);

        // Deploy hook via CREATE2 with mined salt
        RouletteHook hook = HookDeployer.deploy(
            0x4e59b44847b379578588920cA78FbF26c0B4956C, // CREATE2 deployer (foundry default)
            pm
        );

        // Deploy tokens
        MockERC20 t0 = new MockERC20("Roulette USD", "rUSD", 18);
        MockERC20 t1 = new MockERC20("Roulette ETH", "rETH", 18);

        // Order currencies (currency0 must be < currency1 address-wise)
        (address c0, address c1) = address(t0) < address(t1)
            ? (address(t0), address(t1))
            : (address(t1), address(t0));

        // Mint to deployer for seed liquidity
        t0.mint(msg.sender, 1_000_000 ether);
        t1.mint(msg.sender, 1_000_000 ether);

        // Initialize pool
        PoolKey memory key = PoolKey({
            currency0: Currency.wrap(c0),
            currency1: Currency.wrap(c1),
            fee: LPFeeLibrary.DYNAMIC_FEE_FLAG,
            tickSpacing: 60,
            hooks: IHooks(address(hook))
        });
        pm.initialize(key, 79228162514264337593543950336);

        console2.log("Hook:", address(hook));
        console2.log("PoolManager:", POOL_MANAGER);
        console2.log("Token0:", c0);
        console2.log("Token1:", c1);

        vm.stopBroadcast();
    }
}
```

If X Layer testnet does **not** already have an official PoolManager deployed, add a step at the top of `run()` to deploy a fresh `PoolManager` (`new PoolManager(500_000)` or whatever the constructor expects in this v4 commit), record its address, and use it. This is checked in Step 3.

- [ ] **Step 2: Write `.env.example`**

```bash
cat > /Users/nangua/Desktop/OKX黑客松/.env.example <<'EOF'
PRIVATE_KEY=0x0000000000000000000000000000000000000000000000000000000000000000
XLAYER_TESTNET_RPC=https://testrpc.xlayer.tech
XLAYER_TESTNET_EXPLORER=https://www.oklink.com/x-layer-testnet
EOF
```

- [ ] **Step 3: Verify whether X Layer testnet has a PoolManager**

```bash
# Check Uniswap's official v4 deployments page or X Layer docs
echo "Open https://docs.uniswap.org/contracts/v4/deployments and check X Layer entry"
echo "Open https://web3.okx.com/zh-hans/xlayer/docs and search 'Uniswap v4'"
```
If no official PoolManager exists on X Layer testnet, deploy one in the script (insert above hook deploy):
```solidity
import {PoolManager} from "v4-core/src/PoolManager.sol";
// ...
PoolManager freshPm = new PoolManager(500_000);
IPoolManager pm = IPoolManager(address(freshPm));
console2.log("Deployed fresh PoolManager:", address(pm));
```
And ignore the `POOL_MANAGER` constant (set it to `address(0)` and gate with `if` branch).

- [ ] **Step 4: Dry-run on local Anvil**

```bash
cd /Users/nangua/Desktop/OKX黑客松/contracts
anvil --silent &
ANVIL_PID=$!
sleep 1
# Use a known anvil key
PRIVATE_KEY=0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80 \
  forge script script/Deploy.s.sol --rpc-url http://127.0.0.1:8545 --broadcast
kill $ANVIL_PID
```
Expected: hook deployed at a mined address, pool initialized.

- [ ] **Step 5: Commit**

```bash
cd /Users/nangua/Desktop/OKX黑客松
git add contracts/script/Deploy.s.sol .env.example
git commit -m "feat(contracts): X Layer testnet deploy script (HookMiner + pool init)"
```

---

### Task A15: Deploy to X Layer testnet

**Manual step.** Requires:
- An X Layer testnet wallet with test OKB (get from faucet: search "X Layer testnet faucet" on X Layer docs)
- Verify X Layer testnet chain id (likely 1952 — confirm from docs)

- [ ] **Step 1: Get testnet OKB from faucet**

Open the X Layer testnet faucet, send to your deployer address.

- [ ] **Step 2: Run deploy**

```bash
cd /Users/nangua/Desktop/OKX黑客松/contracts
export PRIVATE_KEY=0x... # your deployer key — DO NOT COMMIT
forge script script/Deploy.s.sol \
  --rpc-url https://testrpc.xlayer.tech \
  --broadcast \
  --slow \
  --verify \
  --verifier blockscout \
  --verifier-url https://www.oklink.com/api/v5/explorer/x-layer-testnet/contract/verify
```
If `--verify` fails for any reason, run without it and verify manually via OKLink later.

- [ ] **Step 3: Record addresses**

Create `deployments/xlayer-testnet.json`:

```bash
mkdir -p /Users/nangua/Desktop/OKX黑客松/deployments
cat > /Users/nangua/Desktop/OKX黑客松/deployments/xlayer-testnet.json <<EOF
{
  "chainId": 1952,
  "rpcUrl": "https://testrpc.xlayer.tech",
  "explorer": "https://www.oklink.com/x-layer-testnet",
  "poolManager": "<paste from console>",
  "rouletteHook": "<paste from console>",
  "token0": "<paste from console>",
  "token1": "<paste from console>",
  "poolKey": {
    "currency0": "<token0>",
    "currency1": "<token1>",
    "fee": 8388608,
    "tickSpacing": 60,
    "hooks": "<rouletteHook>"
  }
}
EOF
```
Fill in real addresses.

- [ ] **Step 4: Test a Safe swap and a Risky swap from cast**

```bash
# Approve token0 to swap router (use the PoolSwapTest deployed alongside, or
# whichever swap entrypoint is available on X Layer; if none, the frontend
# does this — skip this step and validate via the frontend in Phase B).
echo "Validation deferred to frontend smoke test (Task B11)."
```

- [ ] **Step 5: Commit deployment record**

```bash
cd /Users/nangua/Desktop/OKX黑客松
git add deployments/xlayer-testnet.json
git commit -m "chore: record X Layer testnet deployment addresses"
```

---

## Phase B — Frontend (target: 12h)

### Task B1: Initialize Next.js 14 with TypeScript

- [ ] **Step 1: Scaffold**

```bash
cd /Users/nangua/Desktop/OKX黑客松
npx create-next-app@14 frontend \
  --typescript \
  --app \
  --src-dir \
  --no-tailwind \
  --import-alias "@/*" \
  --eslint \
  --no-turbopack
```

- [ ] **Step 2: Install deps**

```bash
cd /Users/nangua/Desktop/OKX黑客松/frontend
npm i wagmi viem@2 @tanstack/react-query @rainbow-me/rainbowkit framer-motion
```

- [ ] **Step 3: Smoke test it runs**

```bash
cd /Users/nangua/Desktop/OKX黑客松/frontend && npm run dev &
sleep 3 && curl -sI http://localhost:3000 | head -1
kill %1 2>/dev/null || true
```
Expected: `HTTP/1.1 200 OK`.

- [ ] **Step 4: Commit**

```bash
cd /Users/nangua/Desktop/OKX黑客松
git add frontend
git commit -m "chore(frontend): Next.js 14 scaffold with wagmi/viem/RainbowKit/framer-motion"
```

---

### Task B2: X Layer chain definition + wagmi config

**Files:**
- Create: `frontend/src/lib/chains.ts`
- Create: `frontend/src/lib/wagmi.ts`

- [ ] **Step 1: Define X Layer testnet**

```typescript
// frontend/src/lib/chains.ts
import { defineChain } from 'viem';

export const xlayerTestnet = defineChain({
  id: 1952,
  name: 'X Layer Testnet',
  nativeCurrency: { name: 'OKB', symbol: 'OKB', decimals: 18 },
  rpcUrls: {
    default: { http: ['https://testrpc.xlayer.tech'] },
  },
  blockExplorers: {
    default: { name: 'OKLink', url: 'https://www.oklink.com/x-layer-testnet' },
  },
  testnet: true,
});
```
Confirm chain id by visiting `https://chainlist.org` or X Layer docs.

- [ ] **Step 2: wagmi config**

```typescript
// frontend/src/lib/wagmi.ts
import { getDefaultConfig } from '@rainbow-me/rainbowkit';
import { xlayerTestnet } from './chains';

export const wagmiConfig = getDefaultConfig({
  appName: 'RouletteSwap',
  projectId: 'YOUR_WALLETCONNECT_PROJECT_ID', // grab one at https://cloud.walletconnect.com
  chains: [xlayerTestnet],
  ssr: false,
});
```

- [ ] **Step 3: Commit**

```bash
cd /Users/nangua/Desktop/OKX黑客松
git add frontend/src/lib/chains.ts frontend/src/lib/wagmi.ts
git commit -m "feat(frontend): X Layer testnet chain + wagmi config"
```

---

### Task B3: Providers + root layout

**Files:**
- Create: `frontend/src/app/providers.tsx`
- Modify: `frontend/src/app/layout.tsx`

- [ ] **Step 1: Providers**

```tsx
// frontend/src/app/providers.tsx
'use client';

import { WagmiProvider } from 'wagmi';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RainbowKitProvider, darkTheme } from '@rainbow-me/rainbowkit';
import '@rainbow-me/rainbowkit/styles.css';
import { wagmiConfig } from '@/lib/wagmi';
import { ReactNode, useState } from 'react';

export function Providers({ children }: { children: ReactNode }) {
  const [qc] = useState(() => new QueryClient());
  return (
    <WagmiProvider config={wagmiConfig}>
      <QueryClientProvider client={qc}>
        <RainbowKitProvider theme={darkTheme()}>{children}</RainbowKitProvider>
      </QueryClientProvider>
    </WagmiProvider>
  );
}
```

- [ ] **Step 2: Wire layout**

Replace `frontend/src/app/layout.tsx` body:

```tsx
import './globals.css';
import { Providers } from './providers';

export const metadata = { title: 'RouletteSwap', description: 'Pick your fee. Or pick your luck.' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en"><body><Providers>{children}</Providers></body></html>
  );
}
```

- [ ] **Step 3: Sanity check dev server**

```bash
cd /Users/nangua/Desktop/OKX黑客松/frontend && npm run dev &
sleep 3 && curl -sI http://localhost:3000 | head -1
kill %1 2>/dev/null || true
```

- [ ] **Step 4: Commit**

```bash
cd /Users/nangua/Desktop/OKX黑客松
git add frontend/src/app/providers.tsx frontend/src/app/layout.tsx
git commit -m "feat(frontend): wagmi + RainbowKit providers"
```

---

### Task B4: Copy ABIs and define contract module

**Files:**
- Create: `frontend/src/abi/RouletteHook.json`
- Create: `frontend/src/abi/MockERC20.json`
- Create: `frontend/src/abi/PoolManager.json`
- Create: `frontend/src/lib/contracts.ts`

- [ ] **Step 1: Copy ABIs from forge build output**

```bash
cd /Users/nangua/Desktop/OKX黑客松
mkdir -p frontend/src/abi
jq '.abi' contracts/out/RouletteHook.sol/RouletteHook.json > frontend/src/abi/RouletteHook.json
jq '.abi' contracts/out/MockERC20.sol/MockERC20.json > frontend/src/abi/MockERC20.json
# PoolManager ABI:
find contracts/out -name "PoolManager.json" -path "*PoolManager.sol*" -exec jq '.abi' {} \; > frontend/src/abi/PoolManager.json
```

- [ ] **Step 2: Contracts module**

```typescript
// frontend/src/lib/contracts.ts
import deployments from '../../../deployments/xlayer-testnet.json';
import RouletteHookAbi from '@/abi/RouletteHook.json';
import MockERC20Abi from '@/abi/MockERC20.json';
import PoolManagerAbi from '@/abi/PoolManager.json';

export const addresses = {
  hook: deployments.rouletteHook as `0x${string}`,
  poolManager: deployments.poolManager as `0x${string}`,
  token0: deployments.token0 as `0x${string}`,
  token1: deployments.token1 as `0x${string}`,
};

export const poolKey = {
  currency0: deployments.poolKey.currency0 as `0x${string}`,
  currency1: deployments.poolKey.currency1 as `0x${string}`,
  fee: deployments.poolKey.fee,
  tickSpacing: deployments.poolKey.tickSpacing,
  hooks: deployments.poolKey.hooks as `0x${string}`,
};

export const abis = {
  RouletteHook: RouletteHookAbi,
  MockERC20: MockERC20Abi,
  PoolManager: PoolManagerAbi,
};
```

Update `frontend/tsconfig.json` `compilerOptions` to add `"resolveJsonModule": true` if not already set.

- [ ] **Step 3: Commit**

```bash
cd /Users/nangua/Desktop/OKX黑客松
git add frontend/src/abi frontend/src/lib/contracts.ts
git commit -m "feat(frontend): import ABIs and deployment addresses"
```

---

### Task B5: hookData encoder utility

**Files:**
- Create: `frontend/src/lib/hookData.ts`

- [ ] **Step 1: Write encoder**

```typescript
// frontend/src/lib/hookData.ts
import { encodeAbiParameters, type Hex } from 'viem';

export function encodeHookData(risky: boolean): Hex {
  return encodeAbiParameters([{ type: 'bool' }], [risky]);
}
```

- [ ] **Step 2: Commit**

```bash
cd /Users/nangua/Desktop/OKX黑客松
git add frontend/src/lib/hookData.ts
git commit -m "feat(frontend): hookData encoder (Safe vs Risky bool)"
```

---

### Task B6: Page shell with wallet connect + mode toggle

**Files:**
- Create: `frontend/src/app/page.tsx`
- Create: `frontend/src/app/globals.css` (replace contents)

- [ ] **Step 1: Page**

```tsx
// frontend/src/app/page.tsx
'use client';

import { ConnectButton } from '@rainbow-me/rainbowkit';
import { useState } from 'react';
import { SwapPanel } from '@/components/SwapPanel';

export const dynamic = 'force-dynamic';

export default function Home() {
  const [risky, setRisky] = useState(false);
  return (
    <main className="page">
      <header>
        <h1>🎰 RouletteSwap</h1>
        <ConnectButton />
      </header>
      <p className="tagline">Pick your fee. Or pick your luck.</p>
      <div className="mode">
        <button className={!risky ? 'active' : ''} onClick={() => setRisky(false)}>Safe — flat 30 bps</button>
        <button className={risky ? 'active risky' : 'risky'} onClick={() => setRisky(true)}>Risky — 5/6 of 5 bps · 1/6 of 155 bps</button>
      </div>
      <SwapPanel risky={risky} />
    </main>
  );
}
```

- [ ] **Step 2: Minimal CSS**

```css
/* frontend/src/app/globals.css */
:root { color-scheme: dark; }
body { margin: 0; background: #0a0a14; color: #fff; font: 14px/1.5 system-ui, sans-serif; }
.page { max-width: 480px; margin: 60px auto; padding: 24px; }
header { display: flex; justify-content: space-between; align-items: center; }
.tagline { color: #888; font-style: italic; margin: 16px 0 24px; }
.mode { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 16px; }
.mode button { padding: 12px; border-radius: 8px; border: 1px solid #333; background: #14141f; color: #ccc; cursor: pointer; }
.mode button.active { border-color: #6cf; background: #1a2a3a; color: #6cf; }
.mode button.risky.active { border-color: #f55; background: #3a1a1a; color: #f99; }
```

- [ ] **Step 3: Stub `SwapPanel`**

```tsx
// frontend/src/components/SwapPanel.tsx
'use client';
export function SwapPanel({ risky }: { risky: boolean }) {
  return <div style={{padding:24,background:'#14141f',borderRadius:8}}>Mode: {risky ? 'Risky' : 'Safe'}</div>;
}
```

- [ ] **Step 4: Visual check**

```bash
cd /Users/nangua/Desktop/OKX黑客松/frontend && npm run dev
```
Open http://localhost:3000. Confirm connect button + two-mode toggle visible. Kill server.

- [ ] **Step 5: Commit**

```bash
cd /Users/nangua/Desktop/OKX黑客松
git add frontend/src/app/page.tsx frontend/src/app/globals.css frontend/src/components/SwapPanel.tsx
git commit -m "feat(frontend): page shell with mode toggle and connect button"
```

---

### Task B7: Token mint + approval flow

For the demo we need users to acquire test tokens. Cheapest path: a "Mint test tokens" button calling `MockERC20.mint(user, 1000e18)` for both tokens, plus a one-time approval to the swap router.

**Files:**
- Modify: `frontend/src/components/SwapPanel.tsx`

- [ ] **Step 1: Implement mint + approve buttons**

```tsx
'use client';
import { useAccount, useReadContract, useWriteContract } from 'wagmi';
import { parseEther } from 'viem';
import { abis, addresses } from '@/lib/contracts';

export function SwapPanel({ risky }: { risky: boolean }) {
  const { address } = useAccount();
  const { writeContractAsync, isPending } = useWriteContract();

  const { data: bal0 } = useReadContract({
    address: addresses.token0,
    abi: abis.MockERC20,
    functionName: 'balanceOf',
    args: address ? [address] : undefined,
    query: { enabled: !!address, refetchInterval: 4000 },
  });

  async function mint() {
    if (!address) return;
    await writeContractAsync({
      address: addresses.token0,
      abi: abis.MockERC20,
      functionName: 'mint',
      args: [address, parseEther('1000')],
    });
    await writeContractAsync({
      address: addresses.token1,
      abi: abis.MockERC20,
      functionName: 'mint',
      args: [address, parseEther('1000')],
    });
  }

  return (
    <div style={{ padding: 24, background: '#14141f', borderRadius: 8 }}>
      <div>Mode: <b style={{ color: risky ? '#f99' : '#6cf' }}>{risky ? 'Risky' : 'Safe'}</b></div>
      <div style={{ marginTop: 12 }}>Token0 balance: {bal0 ? (Number(bal0) / 1e18).toFixed(2) : '—'}</div>
      <button disabled={!address || isPending} onClick={mint} style={{ marginTop: 12, padding: '10px 16px' }}>
        {isPending ? 'Minting…' : 'Mint 1000 of each test token'}
      </button>
    </div>
  );
}
```

- [ ] **Step 2: Manual test** — connect wallet on X Layer testnet, click mint, confirm balances update.

- [ ] **Step 3: Commit**

```bash
cd /Users/nangua/Desktop/OKX黑客松
git add frontend/src/components/SwapPanel.tsx
git commit -m "feat(frontend): mint test tokens UI with live balance"
```

---

### Task B8: Swap action via PoolSwapTest

To swap, we call a `PoolSwapTest` (test router from v4-core/test) deployed alongside in the Deploy script. **Add deployment of the swap router** in `Deploy.s.sol` if not already there, redeploy, and re-record its address as `swapRouter` in `deployments/xlayer-testnet.json`.

**Files:**
- Modify: `contracts/script/Deploy.s.sol`
- Modify: `deployments/xlayer-testnet.json`
- Modify: `frontend/src/lib/contracts.ts`
- Modify: `frontend/src/components/SwapPanel.tsx`
- Create: `frontend/src/abi/PoolSwapTest.json`

- [ ] **Step 1: In `Deploy.s.sol`, add swap router deployment**

Right after deploying `MockERC20`s, append:

```solidity
import {PoolSwapTest} from "v4-core/src/test/PoolSwapTest.sol";
// ...inside run():
PoolSwapTest swapRouter = new PoolSwapTest(pm);
console2.log("SwapRouter:", address(swapRouter));

// Approve tokens from deployer to swap router for the initial smoke test
t0.approve(address(swapRouter), type(uint256).max);
t1.approve(address(swapRouter), type(uint256).max);
```

Redeploy:
```bash
cd /Users/nangua/Desktop/OKX黑客松/contracts
forge script script/Deploy.s.sol --rpc-url https://testrpc.xlayer.tech --broadcast --slow
```
Update `deployments/xlayer-testnet.json` with the new `swapRouter` field.

- [ ] **Step 2: Copy PoolSwapTest ABI**

```bash
cd /Users/nangua/Desktop/OKX黑客松
find contracts/out -name "PoolSwapTest.json" -exec jq '.abi' {} \; > frontend/src/abi/PoolSwapTest.json
```

- [ ] **Step 3: Add to contracts module**

```typescript
// append to frontend/src/lib/contracts.ts
import PoolSwapTestAbi from '@/abi/PoolSwapTest.json';

export const addresses = {
  // ... previous
  swapRouter: (deployments as any).swapRouter as `0x${string}`,
};

export const abis = {
  // ... previous
  PoolSwapTest: PoolSwapTestAbi,
};
```

- [ ] **Step 4: Implement swap call in `SwapPanel`**

Append below mint button:

```tsx
import { encodeHookData } from '@/lib/hookData';
import { poolKey } from '@/lib/contracts';

async function swap() {
  if (!address) return;
  // Approve once
  await writeContractAsync({
    address: addresses.token0,
    abi: abis.MockERC20,
    functionName: 'approve',
    args: [addresses.swapRouter, parseEther('1000000')],
  });
  await writeContractAsync({
    address: addresses.swapRouter,
    abi: abis.PoolSwapTest,
    functionName: 'swap',
    args: [
      poolKey,
      {
        zeroForOne: true,
        amountSpecified: -parseEther('1'), // 1 token exact in
        sqrtPriceLimitX96: BigInt('4295128740'), // MIN_SQRT_PRICE + 1
      },
      { takeClaims: false, settleUsingBurn: false },
      encodeHookData(risky),
    ],
  });
}
```

Add a "Swap 1 token0 → token1" button bound to `swap()`.

- [ ] **Step 5: Smoke test** — connect wallet, mint, click swap, confirm tx lands on OKLink.

- [ ] **Step 6: Commit**

```bash
cd /Users/nangua/Desktop/OKX黑客松
git add contracts/script/Deploy.s.sol deployments/xlayer-testnet.json frontend/src
git commit -m "feat: swap router deployment + frontend swap action"
```

---

### Task B9: Subscribe to `RouletteResult` events and trigger result modal

**Files:**
- Create: `frontend/src/components/ResultModal.tsx`
- Create: `frontend/src/components/Dice.tsx`
- Modify: `frontend/src/components/SwapPanel.tsx`

- [ ] **Step 1: Dice animation component**

```tsx
// frontend/src/components/Dice.tsx
'use client';
import { motion } from 'framer-motion';

export function Dice({ result }: { result: 'safe' | 'survive' | 'bust' | null }) {
  if (!result) return null;
  const emoji = result === 'bust' ? '💀' : result === 'survive' ? '🎉' : '🛡️';
  return (
    <motion.div
      initial={{ scale: 0, rotate: -180 }}
      animate={{ scale: 1, rotate: 720 }}
      transition={{ type: 'spring', duration: 1.2 }}
      style={{ fontSize: 96, textAlign: 'center' }}
    >
      {emoji}
    </motion.div>
  );
}
```

- [ ] **Step 2: ResultModal**

```tsx
// frontend/src/components/ResultModal.tsx
'use client';
import { Dice } from './Dice';

export function ResultModal({
  result,
  onClose,
}: {
  result: null | { risky: boolean; bust: boolean; feePips: number };
  onClose: () => void;
}) {
  if (!result) return null;
  const kind = !result.risky ? 'safe' : result.bust ? 'bust' : 'survive';
  const title =
    kind === 'safe' ? 'Safe swap — 30 bps' :
    kind === 'survive' ? 'You survived! 5 bps' :
    'Bust 💀 155 bps';
  const tweet = encodeURIComponent(
    kind === 'bust'
      ? `I just paid 155 bps on a Risky swap via @XLayerOfficial RouletteSwap 💀`
      : kind === 'survive'
      ? `Just took home a 5 bps Risky swap on @XLayerOfficial RouletteSwap 🎰`
      : `Safe-swapped on @XLayerOfficial RouletteSwap`
  );
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.8)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ background: '#14141f', padding: 32, borderRadius: 12, minWidth: 320 }}>
        <Dice result={kind} />
        <h2 style={{ textAlign: 'center', margin: '16px 0' }}>{title}</h2>
        <div style={{ display: 'flex', gap: 8 }}>
          <a href={`https://twitter.com/intent/tweet?text=${tweet}`} target="_blank" style={{ flex: 1, padding: 10, background: '#1d9bf0', color: '#fff', borderRadius: 8, textAlign: 'center', textDecoration: 'none' }}>Share on X</a>
          <button onClick={onClose} style={{ flex: 1, padding: 10 }}>Close</button>
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 3: Subscribe in `SwapPanel`**

```tsx
import { useWatchContractEvent } from 'wagmi';
import { useState } from 'react';
import { ResultModal } from './ResultModal';

// inside component body:
const [result, setResult] = useState<null | { risky: boolean; bust: boolean; feePips: number }>(null);

useWatchContractEvent({
  address: addresses.hook,
  abi: abis.RouletteHook,
  eventName: 'RouletteResult',
  onLogs(logs) {
    for (const log of logs) {
      const args = (log as any).args as { swapper: string; risky: boolean; bust: boolean; feePips: number };
      if (args.swapper.toLowerCase() === address?.toLowerCase()) {
        setResult({ risky: args.risky, bust: args.bust, feePips: args.feePips });
      }
    }
  },
});

// render at bottom:
return (
  <>
    {/* existing panel */}
    <ResultModal result={result} onClose={() => setResult(null)} />
  </>
);
```

- [ ] **Step 4: Smoke test end-to-end** — connect wallet, mint, swap Risky, see dice + outcome modal.

- [ ] **Step 5: Commit**

```bash
cd /Users/nangua/Desktop/OKX黑客松
git add frontend/src/components
git commit -m "feat(frontend): RouletteResult subscription + dice modal + share on X"
```

---

### Task B10: Pool stats card

**Files:**
- Create: `frontend/src/components/PoolStats.tsx`
- Modify: `frontend/src/app/page.tsx`

- [ ] **Step 1: PoolStats**

```tsx
'use client';
import { useBlockNumber } from 'wagmi';
import { addresses } from '@/lib/contracts';

export function PoolStats() {
  const { data: block } = useBlockNumber({ watch: true });
  return (
    <div style={{ padding: 16, background: '#14141f', borderRadius: 8, marginBottom: 16, fontSize: 12, color: '#888' }}>
      <div>Hook: <a href={`https://www.oklink.com/x-layer-testnet/address/${addresses.hook}`} target="_blank" style={{ color: '#6cf' }}>{addresses.hook.slice(0,10)}…</a></div>
      <div>Block: {block?.toString() ?? '—'}</div>
    </div>
  );
}
```

- [ ] **Step 2: Wire** — add `<PoolStats />` above the mode toggle in `page.tsx`.

- [ ] **Step 3: Commit**

```bash
cd /Users/nangua/Desktop/OKX黑客松
git add frontend/src/components/PoolStats.tsx frontend/src/app/page.tsx
git commit -m "feat(frontend): pool stats card with block ticker and hook address link"
```

---

### Task B11: Live end-to-end smoke test on X Layer testnet

- [ ] **Step 1: Boot frontend**

```bash
cd /Users/nangua/Desktop/OKX黑客松/frontend && npm run dev
```

- [ ] **Step 2: Run the 5-step demo flow**

1. Connect wallet on X Layer testnet
2. Mint tokens — confirm balance increases
3. Toggle to **Safe** — Swap 1 token — confirm modal "Safe swap — 30 bps"
4. Toggle to **Risky** — Swap repeatedly until you see both **survive** and **bust** outcomes
5. Click "Share on X" — confirm Twitter compose opens with right text

- [ ] **Step 3: Capture screenshots / screen recording for the demo video** — save under `assets/`.

- [ ] **Step 4: If anything fails, debug before continuing** — do not skip.

---

## Phase C — Submission (target: 4h)

### Task C1: README

**Files:**
- Modify: `README.md`

- [ ] **Step 1: Write README following this exact structure (AI judges parse top-down)**

```markdown
# 🎰 RouletteSwap

**Uniswap, but every swap is a coin flip you opt into.**

A single Uniswap v4 hook that lets swappers choose between Safe (flat 30 bps fee) and Risky (5/6 chance of 5 bps, 1/6 chance of 155 bps). **Expected value is identical** — LPs neutral, swappers self-select on risk appetite.

OKX X Layer "Hook the Future" Hackathon · May 2026 submission.

## ⚡ TL;DR

| Mode | Probability | Fee | Total bps |
|------|-------------|-----|-----------|
| Safe | 100% | 30 bps | 30 bps |
| Risky — survive | 5/6 | 5 bps | 5 bps |
| Risky — bust | 1/6 | 155 bps | 155 bps |

EV(Safe) = EV(Risky) = 30 bps. **LP-neutral by construction.**

## 🔗 Live on X Layer Testnet

- Hook: [`<address>`](https://www.oklink.com/x-layer-testnet/address/<address>)
- PoolManager: [`<address>`](https://www.oklink.com/x-layer-testnet/address/<address>)
- Demo: [https://roulette-swap.vercel.app](https://roulette-swap.vercel.app) (or local: `cd frontend && npm run dev`)
- Project X: [@RouletteSwap](https://x.com/<handle>)

## 🧠 Why this is interesting

Most v4 hooks adjust fees for everyone uniformly. RouletteSwap introduces **per-swap, opt-in risk routing** — a new primitive enabled by `hookData`. Risk-loving swappers get a new utility; LPs see no expected-value impact; the pool gets a story.

## 🏗 Architecture

[Insert architecture diagram from spec §4]

Single contract, no oracles, no governance, no admin keys. Pool fee is `DYNAMIC_FEE_FLAG`; the hook returns an LP-fee override on every swap.

## 🔐 Randomness disclosure

Hackathon implementation uses `keccak256(prevrandao, blocknumber, sender, nonce) % 6`. **Production deployment requires Pyth Entropy, Chainlink VRF, or a commit-reveal scheme** to prevent miner/searcher manipulation. We chose to ship this clearly and document the tradeoff rather than handwave it.

## 🧪 Tests

`forge test -vv` — full suite green including statistical EV-identity invariant (1200-trial Monte Carlo).

## 🚀 Running locally

[concrete steps]

## 📄 License

MIT
```

Fill in addresses, project X handle, and copy the architecture diagram (ASCII or render via mermaid).

- [ ] **Step 2: Commit**

```bash
cd /Users/nangua/Desktop/OKX黑客松
git add README.md
git commit -m "docs: comprehensive README for hackathon submission"
```

---

### Task C2: Demo video (1.5–2 min)

**Files:**
- Create: `demo-script.md`
- Create: `assets/demo.mp4` (binary, do not commit if > 25MB; host elsewhere and link)

- [ ] **Step 1: Write the script** (in `demo-script.md`):

```markdown
# Demo video script (~90 seconds)

## Scene 1 (0:00–0:15) — Hook
"Uniswap, but every swap is a coin flip you opt into."
[Show landing page with Safe/Risky toggle]

## Scene 2 (0:15–0:35) — The mechanic
"Pool runs a dynamic fee. The hook lets each swapper pick:
 — Safe: a flat 30 bps fee, always.
 — Risky: 5/6 of the time you pay 5 bps. 1/6 you pay 155.
 The expected value is identical. LPs don't lose."
[Show fee table]

## Scene 3 (0:35–0:55) — Safe swap demo
[Click Safe, swap 1 token. Result modal: 30 bps. Closes.]

## Scene 4 (0:55–1:30) — Risky swap demo (capture both outcomes)
[Click Risky. Swap. Survive — celebrate. Swap again. Bust — comedic reaction.]

## Scene 5 (1:30–1:50) — Wrap
"Single Hook contract. No oracles. Deployed on X Layer testnet. Code on GitHub, link below."
[Show address links + GitHub URL]
```

- [ ] **Step 2: Record**

Use QuickTime (mac) or OBS. Tools:
- Screen recording at 1080p
- Voiceover via macOS built-in voice recorder, layered in iMovie
- Or just type captions onscreen if voice is hard

- [ ] **Step 3: Upload to a public host** (YouTube unlisted / Loom). Update README link.

- [ ] **Step 4: Commit script**

```bash
cd /Users/nangua/Desktop/OKX黑客松
git add demo-script.md
git commit -m "docs: demo video script"
```

---

### Task C3: Create project X (Twitter) account + launch thread

OKX rules **require** an independent X account that's @-tagged in submission and posts during the hackathon period.

- [ ] **Step 1: Register** `@RouletteSwap` (or closest available variant).

- [ ] **Step 2: First post — launch thread (≥ 3 tweets)**

Tweet 1:
> 🎰 Introducing RouletteSwap — a Uniswap v4 Hook where every swap is a coin flip you opt into.
> Safe: flat 30 bps · Risky: 5/6 of 5 bps · 1/6 of 155 bps. EV identical. LPs neutral.
> Live on @XLayerOfficial testnet 🧵

Tweet 2:
> Built for @XLayerOfficial × @Uniswap × @flapdotsh Hook the Future hackathon.
> One contract. No oracles. No admin keys. Just pure opt-in risk routing.
> [link to GitHub]

Tweet 3:
> Demo: [link]
> Hook: [OKLink address link]
> EV table:
> [image of fee table]

- [ ] **Step 3: Pin tweet 1.**

---

### Task C4: Submission Google Form

- [ ] **Step 1: Get the Google Form URL from OKX hackathon page**
- [ ] **Step 2: Fill it out:**
  - Hook contract address on X Layer testnet
  - PoolManager + Pool key (currency0/currency1/fee/tickSpacing/hooks)
  - Project X (Twitter) handle
  - GitHub repo URL (push first!)
  - Demo video URL
  - Wallet address for prize disbursement (self-custody)
  - Tag `@XLayerOfficial @Uniswap @flapdotsh` in the X account bio
- [ ] **Step 3: Push to GitHub** before submitting:
```bash
cd /Users/nangua/Desktop/OKX黑客松
# Create a public GitHub repo via gh CLI or web; then:
git remote add origin git@github.com:<you>/roulette-swap.git
git push -u origin main
```
- [ ] **Step 4: Submit form.** Take a screenshot of confirmation. Done.

---

## Self-Review checklist (run before executing)

**Spec coverage:**
- §1 Pitch → README ✓
- §2 Mechanism (fee table, EV identity) → Tasks A8, A10, A11 ✓
- §3 Rubric story → README + demo script ✓
- §4 Architecture (single hook, dynamic fee) → Task A3 ✓
- §5 Randomness (keccak with nonce) → Task A10 ✓
- §6 Error handling (default to Safe, beforeInitialize reject) → Tasks A6, A9 ✓
- §7 Test strategy → Tasks A5–A12, B11 ✓
- §8 Frontend → Phase B ✓
- §9 Deliverables (addresses, X account, demo, submission form) → Phase C ✓
- §10 Time budget → matches phases A/B/C totals
- §11 YAGNI list → no tasks violate
- §12 Risks → addressed: HookMiner step explicit, X Layer RPC fallback noted in Task A1/A15, donate replaced by dynamic fee (simpler), 1/6 outcome documented in README, RainbowKit defaults used, EV table at top of README

**Type consistency:**
- `RouletteResult` event fields: `(address swapper, PoolId poolId, bool risky, bool bust, int256 amountSpecified, uint24 feePips)` — used identically in all tests and frontend ✓
- `encodeHookData(risky)` returns `Hex` consumed by `swapRouter.swap` ✓
- `feePips` is `uint24` everywhere ✓

**Open assumptions to verify at runtime (not blockers, but flag if they fail):**
- `LPFeeLibrary.DYNAMIC_FEE_FLAG` exists in the pinned v4-core commit → Task A1 verifies
- `LPFeeLibrary.OVERRIDE_FEE_FLAG` (or equivalent) — Task A1 records the actual symbol; A8 uses it
- `Deployers` test helper exposes `swapRouter` / `modifyLiquidityRouter` — Task A7 verifies
- X Layer testnet has a deployed `PoolManager` — Task A14 step 3 verifies; deploy fresh if not
- HookMiner grinds in reasonable time — Task A14 step 4 (local Anvil dry-run) catches blow-up

---

## Execution handoff

Plan complete and saved to `docs/superpowers/plans/2026-05-27-roulette-swap.md`. Two execution options:

**1. Subagent-Driven (recommended)** — fresh subagent per task, review between, fast iteration. Useful for the contract phase where tasks are tightly TDD-cycled and reviewable.

**2. Inline Execution** — execute tasks in this session using executing-plans, batch with checkpoints. Useful if you want to watch every keystroke.

For 36h hackathon mode with one human, **inline execution is probably faster** (no agent-spawn overhead, no context re-derivation cost). But subagent-driven gives better recoverability if a task corrupts state.

Which approach?
