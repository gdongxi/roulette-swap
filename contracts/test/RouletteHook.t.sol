// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {Test, Vm} from "forge-std/Test.sol";
import {Deployers} from "v4-core/test/utils/Deployers.sol";
import {LPFeeLibrary} from "v4-core/src/libraries/LPFeeLibrary.sol";
import {PoolKey} from "v4-core/src/types/PoolKey.sol";
import {IHooks} from "v4-core/src/interfaces/IHooks.sol";
import {IPoolManager} from "v4-core/src/interfaces/IPoolManager.sol";
import {TickMath} from "v4-core/src/libraries/TickMath.sol";
import {BalanceDelta} from "v4-core/src/types/BalanceDelta.sol";
import {PoolSwapTest} from "v4-core/src/test/PoolSwapTest.sol";
import {RouletteHook} from "../src/RouletteHook.sol";
import {HookDeployer} from "./utils/HookDeployer.sol";

contract RouletteHookTest is Test, Deployers {
    RouletteHook internal hook;
    PoolKey internal pk;

    // Event signature must match RouletteHook's exactly.
    bytes32 internal constant RESULT_TOPIC = keccak256("RouletteResult(address,bytes32,bool,bool,int256,uint24)");

    function setUp() public {
        deployFreshManagerAndRouters();
        deployMintAndApprove2Currencies();
        hook = HookDeployer.deploy(address(this), manager);
    }

    function _initPool() internal {
        pk = PoolKey({
            currency0: currency0,
            currency1: currency1,
            fee: LPFeeLibrary.DYNAMIC_FEE_FLAG,
            tickSpacing: 60,
            hooks: IHooks(address(hook))
        });
        manager.initialize(pk, SQRT_PRICE_1_1);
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

    function _swap(bytes memory hookData) internal {
        _swapDir(true, hookData);
    }

    function _swapDir(bool zeroForOne, bytes memory hookData) internal {
        IPoolManager.SwapParams memory params = IPoolManager.SwapParams({
            zeroForOne: zeroForOne,
            amountSpecified: -1e12,
            sqrtPriceLimitX96: zeroForOne ? TickMath.MIN_SQRT_PRICE + 1 : TickMath.MAX_SQRT_PRICE - 1
        });
        swapRouter.swap(pk, params, PoolSwapTest.TestSettings({takeClaims: false, settleUsingBurn: false}), hookData);
    }

    function _captureResult() internal returns (bool risky, bool bust, uint24 feePips) {
        Vm.Log[] memory logs = vm.getRecordedLogs();
        for (uint256 i = 0; i < logs.length; i++) {
            if (logs[i].topics[0] == RESULT_TOPIC) {
                (risky, bust,, feePips) = abi.decode(logs[i].data, (bool, bool, int256, uint24));
                return (risky, bust, feePips);
            }
        }
        revert("RouletteResult not emitted");
    }

    // ---------- beforeInitialize ----------

    function test_BeforeInitialize_RejectsStaticFee() public {
        PoolKey memory badKey = PoolKey({
            currency0: currency0,
            currency1: currency1,
            fee: 3000,
            tickSpacing: 60,
            hooks: IHooks(address(hook))
        });
        vm.expectRevert();
        manager.initialize(badKey, SQRT_PRICE_1_1);
    }

    function test_BeforeInitialize_AcceptsDynamicFee() public {
        _initPool();
    }

    // ---------- Safe mode + hookData defaults ----------

    function test_SafeMode_Emits30bps() public {
        _initPool();
        vm.recordLogs();
        _swap(abi.encode(false));
        (bool risky, bool bust, uint24 feePips) = _captureResult();
        assertEq(risky, false);
        assertEq(bust, false);
        assertEq(feePips, 3000, "Safe must emit 30 bps");
    }

    function test_HookData_EmptyDefaultsToSafe() public {
        _initPool();
        vm.recordLogs();
        _swap("");
        (bool risky,, uint24 feePips) = _captureResult();
        assertEq(risky, false);
        assertEq(feePips, 3000);
    }

    function test_HookData_MalformedDefaultsToSafe() public {
        _initPool();
        vm.recordLogs();
        _swap(hex"deadbeef");
        (bool risky,, uint24 feePips) = _captureResult();
        assertEq(risky, false);
        assertEq(feePips, 3000);
    }

    // ---------- Risky mode ----------

    function test_RiskyMode_ProducesBothOutcomes() public {
        _initPool();
        bytes memory hookData = abi.encode(true);
        uint256 surviveCount;
        uint256 bustCount;

        for (uint256 i = 0; i < 60; i++) {
            vm.roll(block.number + 1);
            vm.prevrandao(bytes32(uint256(keccak256(abi.encode(i + 1)))));

            vm.recordLogs();
            _swapDir(i % 2 == 0, hookData);
            (bool risky, bool bust, uint24 feePips) = _captureResult();
            assertTrue(risky, "must be risky");
            if (bust) {
                assertEq(feePips, 15500, "bust must be 155 bps");
                bustCount++;
            } else {
                assertEq(feePips, 500, "survive must be 5 bps");
                surviveCount++;
            }
        }

        assertGt(bustCount, 0, "no busts in 60 rolls");
        assertGt(surviveCount, 0, "no survives in 60 rolls");
    }

    function test_LPReceivesFees() public {
        _initPool();

        // 100 Safe swaps alternating direction
        for (uint256 i = 0; i < 100; i++) {
            vm.recordLogs();
            _swapDir(i % 2 == 0, abi.encode(false));
        }

        // Settle accrued LP fees by calling modifyLiquidity with delta=0
        BalanceDelta delta = modifyLiquidityRouter.modifyLiquidity(
            pk,
            IPoolManager.ModifyLiquidityParams({tickLower: -120, tickUpper: 120, liquidityDelta: 0, salt: bytes32(0)}),
            ""
        );
        assertTrue(delta.amount0() > 0 || delta.amount1() > 0, "no LP fees accrued");
    }

    function test_RiskyEV_ApproxEqualsSafe() public {
        _initPool();
        bytes memory hookData = abi.encode(true);
        uint256 trials = 600; // multiple of 6
        uint256 totalPips;
        uint256 bustCount;

        for (uint256 i = 0; i < trials; i++) {
            vm.roll(block.number + 1);
            vm.prevrandao(bytes32(uint256(keccak256(abi.encode(i + 1000)))));

            vm.recordLogs();
            _swapDir(i % 2 == 0, hookData);
            (, bool bust, uint24 feePips) = _captureResult();
            totalPips += feePips;
            if (bust) bustCount++;
        }

        // Expected avg = 3000 pips (== Safe). Allow ±20% tolerance for 600 trials.
        uint256 avg = totalPips / trials;
        assertGt(avg, 3000 * 80 / 100, "Risky avg below tolerance");
        assertLt(avg, 3000 * 120 / 100, "Risky avg above tolerance");

        // Expected bust count ≈ trials/6 = 100; allow ±35%
        assertGt(bustCount, 65);
        assertLt(bustCount, 135);
    }
}
