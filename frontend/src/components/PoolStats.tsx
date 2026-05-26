'use client';

import { useBlockNumber } from 'wagmi';
import { addresses, chainInfo, isUnconfigured } from '@/lib/contracts';

export function PoolStats() {
  const { data: block } = useBlockNumber({ watch: true });

  if (isUnconfigured) {
    return (
      <div
        style={{
          padding: 12,
          background: 'rgba(255,85,85,.1)',
          border: '1px solid var(--risky)',
          borderRadius: 8,
          marginBottom: 16,
          fontSize: 12,
          color: 'var(--risky)',
        }}
      >
        ⚠️ <b>Deployment not configured.</b> Edit <code>deployments/xlayer-testnet.json</code> with the
        addresses from <code>forge script Deploy.s.sol</code>.
      </div>
    );
  }

  const shortAddr = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

  return (
    <div
      style={{
        padding: 12,
        background: 'var(--panel)',
        border: '1px solid var(--border)',
        borderRadius: 8,
        marginBottom: 16,
        fontSize: 12,
        color: 'var(--muted)',
      }}
    >
      <div>
        Hook:{' '}
        <a href={`${chainInfo.explorer}/address/${addresses.hook}`} target="_blank" rel="noreferrer">
          {shortAddr(addresses.hook)}
        </a>
      </div>
      <div>Chain id: {chainInfo.id}</div>
      <div>Block: {block?.toString() ?? '—'}</div>
    </div>
  );
}
