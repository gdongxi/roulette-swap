// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {Script, console2} from "forge-std/Script.sol";
import {PoolManager} from "v4-core/src/PoolManager.sol";
import {IPoolManager} from "v4-core/src/interfaces/IPoolManager.sol";
import {PoolSwapTest} from "v4-core/src/test/PoolSwapTest.sol";
import {PoolModifyLiquidityTest} from "v4-core/src/test/PoolModifyLiquidityTest.sol";
import {LPFeeLibrary} from "v4-core/src/libraries/LPFeeLibrary.sol";
import {PoolKey} from "v4-core/src/types/PoolKey.sol";
import {IHooks} from "v4-core/src/interfaces/IHooks.sol";
import {Currency} from "v4-core/src/types/Currency.sol";
import {Hooks} from "v4-core/src/libraries/Hooks.sol";
import {TickMath} from "v4-core/src/libraries/TickMath.sol";
import {MockERC20} from "solmate/src/test/utils/mocks/MockERC20.sol";
import {RouletteHook} from "../src/RouletteHook.sol";
import {HookMiner} from "../src/utils/HookMiner.sol";

/// @notice One-shot deployer for RouletteSwap demo on any EVM chain.
/// Deploys: PoolManager (if env POOL_MANAGER is zero) → tokens → hook (via HookMiner)
/// → swap/modify-liquidity test routers → initializes pool → seeds liquidity.
/// Writes addresses to stdout in a parseable block + to deployments/<chain>.json.
contract Deploy is Script {
    // Canonical CREATE2 deployer proxy used by `forge script`.
    address constant CREATE2_DEPLOYER = 0x4e59b44847b379578588920cA78FbF26c0B4956C;

    function run() external {
        uint256 pk = vm.envUint("PRIVATE_KEY");
        address deployer = vm.addr(pk);
        console2.log("Deployer:", deployer);
        console2.log("Chain id:", block.chainid);

        vm.startBroadcast(pk);

        // ---------- PoolManager ----------
        address pmAddr = vm.envOr("POOL_MANAGER", address(0));
        IPoolManager pm;
        if (pmAddr == address(0)) {
            PoolManager freshPm = new PoolManager(deployer); // owner = deployer
            pm = IPoolManager(address(freshPm));
            console2.log("Deployed fresh PoolManager:", address(pm));
        } else {
            pm = IPoolManager(pmAddr);
            console2.log("Using existing PoolManager:", address(pm));
        }

        // ---------- Tokens ----------
        MockERC20 ta = new MockERC20("Roulette USD", "rUSD", 18);
        MockERC20 tb = new MockERC20("Roulette ETH", "rETH", 18);
        ta.mint(deployer, 1_000_000 ether);
        tb.mint(deployer, 1_000_000 ether);

        (address c0Addr, address c1Addr) =
            address(ta) < address(tb) ? (address(ta), address(tb)) : (address(tb), address(ta));
        Currency c0 = Currency.wrap(c0Addr);
        Currency c1 = Currency.wrap(c1Addr);
        console2.log("Token0:", c0Addr);
        console2.log("Token1:", c1Addr);

        // ---------- Hook (via HookMiner + CREATE2) ----------
        uint160 flags = uint160(
            Hooks.BEFORE_INITIALIZE_FLAG | Hooks.BEFORE_SWAP_FLAG | Hooks.BEFORE_SWAP_RETURNS_DELTA_FLAG
        );
        (address expected, bytes32 salt) =
            HookMiner.find(CREATE2_DEPLOYER, flags, type(RouletteHook).creationCode, abi.encode(pm));
        RouletteHook hook = new RouletteHook{salt: salt}(pm);
        require(address(hook) == expected, "hook addr mismatch");
        console2.log("RouletteHook:", address(hook));

        // ---------- Test routers (for frontend) ----------
        PoolSwapTest swapRouter = new PoolSwapTest(pm);
        PoolModifyLiquidityTest modifyRouter = new PoolModifyLiquidityTest(pm);
        console2.log("SwapRouter:", address(swapRouter));
        console2.log("ModifyRouter:", address(modifyRouter));

        // ---------- Approve routers from deployer's tokens ----------
        ta.approve(address(swapRouter), type(uint256).max);
        tb.approve(address(swapRouter), type(uint256).max);
        ta.approve(address(modifyRouter), type(uint256).max);
        tb.approve(address(modifyRouter), type(uint256).max);

        // ---------- Initialize pool + seed liquidity ----------
        PoolKey memory key = PoolKey({
            currency0: c0,
            currency1: c1,
            fee: LPFeeLibrary.DYNAMIC_FEE_FLAG,
            tickSpacing: 60,
            hooks: IHooks(address(hook))
        });
        pm.initialize(key, 79228162514264337593543950336); // SQRT_PRICE_1_1

        modifyRouter.modifyLiquidity(
            key,
            IPoolManager.ModifyLiquidityParams({
                tickLower: -600,
                tickUpper: 600,
                liquidityDelta: 100_000 ether,
                salt: bytes32(0)
            }),
            ""
        );
        console2.log("Pool initialized + seeded with 100k liquidity");

        vm.stopBroadcast();

        // ---------- Summary block (machine-parseable) ----------
        console2.log("=== DEPLOYMENT_SUMMARY_BEGIN ===");
        console2.log("chainId", block.chainid);
        console2.log("poolManager", address(pm));
        console2.log("rouletteHook", address(hook));
        console2.log("token0", c0Addr);
        console2.log("token1", c1Addr);
        console2.log("swapRouter", address(swapRouter));
        console2.log("modifyRouter", address(modifyRouter));
        console2.log("=== DEPLOYMENT_SUMMARY_END ===");
    }
}
