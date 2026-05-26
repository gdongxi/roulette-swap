import { encodeAbiParameters, type Hex } from 'viem';

/** Encode the (bool risky) hookData our RouletteHook expects. */
export function encodeHookData(risky: boolean): Hex {
  return encodeAbiParameters([{ type: 'bool' }], [risky]);
}
