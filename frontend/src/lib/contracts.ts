import deployment from '../../../deployments/xlayer-testnet.json';
import RouletteHookAbi from '@/abi/RouletteHook.json';
import MockERC20Abi from '@/abi/MockERC20.json';
import PoolSwapTestAbi from '@/abi/PoolSwapTest.json';

export const addresses = {
  poolManager: deployment.poolManager as `0x${string}`,
  hook: deployment.rouletteHook as `0x${string}`,
  token0: deployment.token0 as `0x${string}`,
  token1: deployment.token1 as `0x${string}`,
  swapRouter: deployment.swapRouter as `0x${string}`,
  modifyRouter: deployment.modifyRouter as `0x${string}`,
};

export const poolKey = {
  currency0: deployment.poolKey.currency0 as `0x${string}`,
  currency1: deployment.poolKey.currency1 as `0x${string}`,
  fee: deployment.poolKey.fee,
  tickSpacing: deployment.poolKey.tickSpacing,
  hooks: deployment.poolKey.hooks as `0x${string}`,
};

export const chainInfo = {
  id: deployment.chainId,
  rpcUrl: deployment.rpcUrl,
  explorer: deployment.explorer,
};

export const abis = {
  RouletteHook: RouletteHookAbi as readonly unknown[],
  MockERC20: MockERC20Abi as readonly unknown[],
  PoolSwapTest: PoolSwapTestAbi as readonly unknown[],
};

/** Returns true if `xlayer-testnet.json` is still placeholders (zero addresses). */
export const isUnconfigured = addresses.hook === '0x0000000000000000000000000000000000000000';
