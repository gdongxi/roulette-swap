'use client';

import { useEffect, useState } from 'react';
import { parseEther } from 'viem';
import { useAccount, useReadContract, useWriteContract, useWatchContractEvent } from 'wagmi';
import { addresses, abis, poolKey, isUnconfigured } from '@/lib/contracts';
import { encodeHookData } from '@/lib/hookData';
import { ResultModal, type Result } from './ResultModal';

const MIN_SQRT_PRICE_LIMIT = BigInt('4295128740'); // TickMath.MIN_SQRT_PRICE + 1
const MAX_SQRT_PRICE_LIMIT = BigInt('1461446703485210103287273052203988822378723970341');

export function SwapPanel({ risky }: { risky: boolean }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const acc = useAccount();
  // Defer connected-state reads until after hydration to avoid SSR mismatch.
  const address = mounted ? acc.address : undefined;
  const { writeContractAsync, isPending } = useWriteContract();
  const [amount, setAmount] = useState('1');
  const [zeroForOne, setZeroForOne] = useState(true);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);

  const { data: bal0 } = useReadContract({
    address: addresses.token0,
    abi: abis.MockERC20,
    functionName: 'balanceOf',
    args: address ? [address] : undefined,
    query: { enabled: !!address && !isUnconfigured, refetchInterval: 4000 },
  });
  const { data: bal1 } = useReadContract({
    address: addresses.token1,
    abi: abis.MockERC20,
    functionName: 'balanceOf',
    args: address ? [address] : undefined,
    query: { enabled: !!address && !isUnconfigured, refetchInterval: 4000 },
  });

  useWatchContractEvent({
    address: addresses.hook,
    abi: abis.RouletteHook,
    eventName: 'RouletteResult',
    enabled: !!address && !isUnconfigured,
    poll: true,
    pollingInterval: 2000,
    onLogs(logs) {
      // NB: `swapper` in the event is the PoolManager `sender` (i.e. the swap
      // router), NOT the user's EOA. Filtering by address would never match.
      // For the demo (single-user testnet), showing the latest result is fine.
      const latest = logs[logs.length - 1];
      if (!latest) return;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const args = (latest as any).args as {
        risky: boolean;
        bust: boolean;
        feePips: number | bigint;
      };
      setResult({
        risky: args.risky,
        bust: args.bust,
        feePips: typeof args.feePips === 'bigint' ? Number(args.feePips) : args.feePips,
      });
    },
  });

  async function mint() {
    if (!address) return;
    setError(null);
    try {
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
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  async function approveAll() {
    setError(null);
    try {
      const max = (BigInt(1) << BigInt(256)) - BigInt(1);
      await writeContractAsync({
        address: addresses.token0,
        abi: abis.MockERC20,
        functionName: 'approve',
        args: [addresses.swapRouter, max],
      });
      await writeContractAsync({
        address: addresses.token1,
        abi: abis.MockERC20,
        functionName: 'approve',
        args: [addresses.swapRouter, max],
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  async function swap() {
    if (!address) return;
    setError(null);
    try {
      const amt = parseEther(amount || '1');
      await writeContractAsync({
        address: addresses.swapRouter,
        abi: abis.PoolSwapTest,
        functionName: 'swap',
        args: [
          poolKey,
          {
            zeroForOne,
            amountSpecified: -amt, // exact-input
            sqrtPriceLimitX96: zeroForOne ? MIN_SQRT_PRICE_LIMIT : MAX_SQRT_PRICE_LIMIT,
          },
          { takeClaims: false, settleUsingBurn: false },
          encodeHookData(risky),
        ],
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  const fmt = (b: unknown) => (typeof b === 'bigint' ? (Number(b) / 1e18).toFixed(2) : '—');

  return (
    <>
      <div style={{ padding: 20, background: 'var(--panel)', border: '1px solid var(--border)', borderRadius: 8 }}>
        {!address && <div style={{ color: 'var(--muted)' }}>Connect a wallet to start.</div>}
        {address && (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12, fontSize: 12, color: 'var(--muted)' }}>
              <div>Token0: <b style={{ color: 'var(--text)' }}>{fmt(bal0)}</b></div>
              <div>Token1: <b style={{ color: 'var(--text)' }}>{fmt(bal1)}</b></div>
            </div>

            <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
              <button onClick={mint} disabled={isPending || isUnconfigured} style={btn()}>1. Mint 1000 of each</button>
              <button onClick={approveAll} disabled={isPending || isUnconfigured} style={btn()}>2. Approve router</button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 8, marginBottom: 12, alignItems: 'center' }}>
              <input
                type="number"
                step="0.1"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                style={{
                  padding: 12,
                  background: 'var(--bg)',
                  border: '1px solid var(--border)',
                  borderRadius: 8,
                  color: 'var(--text)',
                  fontSize: 16,
                }}
              />
              <button
                onClick={() => setZeroForOne((v) => !v)}
                style={{ ...btn(), padding: '12px 14px' }}
                title="toggle swap direction"
              >
                {zeroForOne ? 'T0 → T1' : 'T1 → T0'}
              </button>
            </div>

            <button
              onClick={swap}
              disabled={isPending || isUnconfigured}
              style={{
                width: '100%',
                padding: 16,
                background: risky ? 'var(--risky)' : 'var(--safe)',
                color: '#000',
                border: 'none',
                borderRadius: 10,
                fontSize: 16,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              {isPending ? '⏳ Pending…' : risky ? '🎰 Risky Swap' : '🛡️ Safe Swap'}
            </button>

            {error && (
              <div style={{ marginTop: 12, padding: 10, background: 'rgba(255,85,85,.1)', border: '1px solid var(--risky)', borderRadius: 6, fontSize: 11, color: 'var(--risky)', wordBreak: 'break-word' }}>
                {error.slice(0, 240)}
              </div>
            )}
          </>
        )}
      </div>
      <ResultModal result={result} onClose={() => setResult(null)} />
    </>
  );
}

function btn(): React.CSSProperties {
  return {
    flex: 1,
    padding: '10px 12px',
    background: 'transparent',
    color: 'var(--text)',
    border: '1px solid var(--border)',
    borderRadius: 8,
    cursor: 'pointer',
    fontSize: 12,
  };
}
