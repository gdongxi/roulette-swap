// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {BaseHook} from "./base/BaseHook.sol";
import {Hooks} from "v4-core/src/libraries/Hooks.sol";
import {LPFeeLibrary} from "v4-core/src/libraries/LPFeeLibrary.sol";
import {IPoolManager} from "v4-core/src/interfaces/IPoolManager.sol";
import {PoolKey} from "v4-core/src/types/PoolKey.sol";
import {PoolId, PoolIdLibrary} from "v4-core/src/types/PoolId.sol";
import {BeforeSwapDelta, BeforeSwapDeltaLibrary} from "v4-core/src/types/BeforeSwapDelta.sol";

/// @title RouletteHook
/// @notice "Uniswap, but every swap is a coin flip you opt into."
///         Pool fee is dynamic; on each swap, this hook returns either a flat
///         30 bps (Safe mode) or a randomized 5 bps / 155 bps (Risky mode) so
///         the *expected* fee is identical and LPs are EV-neutral.
contract RouletteHook is BaseHook {
    using PoolIdLibrary for PoolKey;

    // Hook-returned LP fee in pips. 1 bp = 100 pips.
    uint24 internal constant FEE_SAFE_PIPS = 3_000;       //  30 bps  (Safe)
    uint24 internal constant FEE_SURVIVE_PIPS = 500;      //   5 bps  (Risky survive)
    uint24 internal constant FEE_BUST_PIPS = 15_500;      // 155 bps  (Risky bust)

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

    error DynamicFeeRequired();

    function _beforeInitialize(address, PoolKey calldata key, uint160) internal pure override returns (bytes4) {
        if (key.fee != LPFeeLibrary.DYNAMIC_FEE_FLAG) revert DynamicFeeRequired();
        return BaseHook.beforeInitialize.selector;
    }

    function _decodeRisky(bytes calldata hookData) internal pure returns (bool risky) {
        if (hookData.length != 32) return false;
        risky = abi.decode(hookData, (bool));
    }

    function _roll(address swapper) internal returns (uint256 outcome) {
        unchecked {
            ++_nonce;
        }
        outcome = uint256(keccak256(abi.encode(block.prevrandao, block.number, swapper, _nonce))) % ROLL_RANGE;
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
            if (_roll(sender) == BUST_OUTCOME) {
                feePips = FEE_BUST_PIPS;
                bust = true;
            } else {
                feePips = FEE_SURVIVE_PIPS;
            }
        } else {
            feePips = FEE_SAFE_PIPS;
        }

        emit RouletteResult(sender, key.toId(), risky, bust, params.amountSpecified, feePips);

        return (BaseHook.beforeSwap.selector, BeforeSwapDeltaLibrary.ZERO_DELTA, feePips | LPFeeLibrary.OVERRIDE_FEE_FLAG);
    }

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
