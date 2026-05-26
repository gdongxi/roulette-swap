# v4 API findings (recorded from lib/ reads on 2026-05-27)

## Pinned commits
- `lib/v4-core` @ `e50237c4` (tag v4.0.0)
- `lib/v4-periphery` @ `9dafaae`
- `lib/solmate` @ `89365b8`
- `lib/forge-std` @ tag v1.16.1

## ⚠️ Discovery: BaseHook is NOT in v4-periphery anymore
v4-periphery commit `5da22e6` (2026-02-06) removed `BaseHook.sol` and `HookMiner.sol`
("remove hooks and move to hook repo"). They now live in
`Uniswap/v4-hooks-public` — but that repo's pinned v4-core (`46c68346`) has
`SwapParams` moved into a new `PoolOperation.sol` file that does NOT exist in our
v4.0.0. Mixing the two breaks imports.

**Resolution**: vendor a minimal `BaseHook` and a copy of `HookMiner` into our
own source tree. Self-contained, no version drift.

## LPFeeLibrary (in `v4-core/src/libraries/LPFeeLibrary.sol`)
- `DYNAMIC_FEE_FLAG = 0x800000` (uint24)
- `OVERRIDE_FEE_FLAG = 0x400000` (uint24) — OR with desired pips in beforeSwap's third return to override per-swap
- Fee unit: pips (1 pip = 0.0001%); 1 bp = 100 pips
  - 5 bps  = 500 pips
  - 30 bps = 3000 pips
  - 155 bps = 15500 pips

## Hooks library (in `v4-core/src/libraries/Hooks.sol`)
- Permission constants (bottom 14 bits of hook address):
  - `BEFORE_INITIALIZE_FLAG = 1 << 13`
  - `BEFORE_SWAP_FLAG = 1 << 7`
  - `BEFORE_SWAP_RETURNS_DELTA_FLAG = 1 << 3`  ← NOTE: "RETURNS" plural in flag name
- `ALL_HOOK_MASK = (1 << 14) - 1`
- `Permissions` struct field names use singular `beforeSwapReturnDelta`
  (inconsistent with the FLAG name — Uniswap quirk)

## SwapParams (in `v4-core/src/interfaces/IPoolManager.sol` for our v4.0.0)
- Imported as `IPoolManager.SwapParams` (NOT `PoolOperation.SwapParams` which is a newer convention)
- Fields: `bool zeroForOne, int256 amountSpecified, uint160 sqrtPriceLimitX96`

## IHooks interface (v4.0.0)
- `beforeSwap(address, PoolKey, IPoolManager.SwapParams, bytes) returns (bytes4, BeforeSwapDelta, uint24)`
- `beforeInitialize(address, PoolKey, uint160) returns (bytes4)`
- `afterSwap(address, PoolKey, IPoolManager.SwapParams, BalanceDelta, bytes) returns (bytes4, int128)`

## Deployers test helper (`v4-core/test/utils/Deployers.sol`)
- `deployFreshManagerAndRouters()` → sets `manager`, `swapRouter`, `modifyLiquidityRouter`, `swapRouterNoChecks`
- `deployMintAndApprove2Currencies()` → returns `(Currency, Currency)` and stores `currency0`/`currency1`
- `swapRouter` is `PoolSwapTest`
- `modifyLiquidityRouter` is `PoolModifyLiquidityTest`

## HookMiner.find signature
```solidity
function find(address deployer, uint160 flags, bytes memory creationCode, bytes memory constructorArgs)
    internal view returns (address hookAddress, bytes32 salt)
```
For `forge test`: deployer is `address(this)`. For `forge script`: deployer is `0x4e59b44847b379578588920cA78FbF26c0B4956C` (canonical CREATE2 proxy).

## MockERC20 already exists
Solmate ships `lib/solmate/src/test/utils/mocks/MockERC20.sol`. No need to write our own — we'll just import this in tests. For the deploy script (where we want a `mint` callable by anyone) we'll wrap or inline.
