'use client';

import { useEffect, useState } from 'react';
import { parseEther, decodeEventLog, type Log, type Abi } from 'viem';
import { useAccount, useReadContract, useWriteContract, usePublicClient } from 'wagmi';
import { addresses, abis, poolKey, isUnconfigured } from '@/lib/contracts';
import { encodeHookData } from '@/lib/hookData';
import { useT } from '@/lib/i18n';
import { useSessionStats } from '@/lib/sessionStats';
import { ResultModal, type Result } from './ResultModal';

const MIN_SQRT_PRICE_LIMIT = BigInt('4295128740'); // TickMath.MIN_SQRT_PRICE + 1
const MAX_SQRT_PRICE_LIMIT = BigInt('1461446703485210103287273052203988822378723970341');

export function SwapPanel({ risky }: { risky: boolean }) {
  const t = useT();
  const { record } = useSessionStats();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const acc = useAccount();
  // Defer connected-state reads until after hydration to avoid SSR mismatch.
  const address = mounted ? acc.address : undefined;
  const { writeContractAsync, isPending } = useWriteContract();
  const publicClient = usePublicClient();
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

  // Decode the RouletteResult log out of a swap receipt. Receipt-based
  // extraction is far more reliable than event subscription on HTTP RPCs.
  function tryExtractResult(logs: Log[]): Result | null {
    const hookAbi = abis.RouletteHook as Abi;
    for (const log of logs) {
      if (log.address.toLowerCase() !== addresses.hook.toLowerCase()) continue;
      try {
        const decoded = decodeEventLog({ abi: hookAbi, data: log.data, topics: log.topics });
        if (decoded.eventName !== 'RouletteResult') continue;
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const a = decoded.args as any;
        return {
          risky: a.risky,
          bust: a.bust,
          feePips: typeof a.feePips === 'bigint' ? Number(a.feePips) : a.feePips,
        };
      } catch {
        // not a hook event, skip
      }
    }
    return null;
  }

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
    if (!address || !publicClient) return;
    setError(null);
    try {
      const amt = parseEther(amount || '1');
      const hash = await writeContractAsync({
        address: addresses.swapRouter,
        abi: abis.PoolSwapTest,
        functionName: 'swap',
        args: [
          poolKey,
          {
            zeroForOne,
            amountSpecified: -amt,
            sqrtPriceLimitX96: zeroForOne ? MIN_SQRT_PRICE_LIMIT : MAX_SQRT_PRICE_LIMIT,
          },
          { takeClaims: false, settleUsingBurn: false },
          encodeHookData(risky),
        ],
      });
      // eslint-disable-next-line no-console
      console.log('[RouletteSwap] tx hash:', hash);
      const receipt = await publicClient.waitForTransactionReceipt({ hash });
      // eslint-disable-next-line no-console
      console.log('[RouletteSwap] receipt, logs:', receipt.logs.length);
      const r = tryExtractResult(receipt.logs as Log[]);
      // eslint-disable-next-line no-console
      console.log('[RouletteSwap] extracted result:', r);
      if (r) {
        setResult(r);
        record({ risky: r.risky, bust: r.bust, feePips: r.feePips });
      } else setError('Swap landed but no RouletteResult event found (check console)');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  const fmt = (b: unknown) => (typeof b === 'bigint' ? (Number(b) / 1e18).toFixed(2) : '—');

  return (
    <>
      <div
        style={{
          padding: 20,
          background: 'var(--panel)',
          border: '1px solid var(--border)',
          borderRadius: 12,
          backdropFilter: 'blur(10px)',
          boxShadow: '0 8px 32px rgba(0,0,0,0.4)',
        }}
      >
        {!address && (
          <div style={{ color: 'var(--muted)', textAlign: 'center', padding: '24px 0' }}>
            {t('empty_state')}
          </div>
        )}
        {address && (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12, fontSize: 12, color: 'var(--muted)' }}>
              <div>Token0: <b style={{ color: 'var(--text)' }}>{fmt(bal0)}</b></div>
              <div>Token1: <b style={{ color: 'var(--text)' }}>{fmt(bal1)}</b></div>
            </div>

            <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
              <button onClick={mint} disabled={isPending || isUnconfigured} style={btn()}>{t('mint_btn')}</button>
              <button onClick={approveAll} disabled={isPending || isUnconfigured} style={btn()}>{t('approve_btn')}</button>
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
                padding: 18,
                background: risky
                  ? 'linear-gradient(135deg, #ff5555 0%, #ff7755 100%)'
                  : 'linear-gradient(135deg, #6cf 0%, #4ad 100%)',
                color: '#000',
                border: 'none',
                borderRadius: 12,
                fontSize: 17,
                fontWeight: 800,
                letterSpacing: '0.02em',
                cursor: isPending ? 'wait' : 'pointer',
                transition: 'all 200ms',
                boxShadow: risky
                  ? '0 8px 24px rgba(255,85,85,0.35), inset 0 1px 0 rgba(255,255,255,0.25)'
                  : '0 8px 24px rgba(102,204,255,0.35), inset 0 1px 0 rgba(255,255,255,0.25)',
                opacity: isPending ? 0.6 : 1,
              }}
            >
              {isPending ? t('swap_pending') : risky ? t('swap_risky') : t('swap_safe')}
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
