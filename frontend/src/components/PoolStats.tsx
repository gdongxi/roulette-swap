'use client';

import { useBlockNumber } from 'wagmi';
import { addresses, chainInfo, isUnconfigured } from '@/lib/contracts';
import { useT } from '@/lib/i18n';

export function PoolStats() {
  const t = useT();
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
        ⚠️ <b>Deployment not configured.</b> Edit <code>deployments/xlayer-testnet.json</code>.
      </div>
    );
  }

  const shortAddr = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

  return (
    <div
      style={{
        padding: 14,
        background: 'var(--panel)',
        border: '1px solid var(--border)',
        borderRadius: 10,
        marginBottom: 14,
        fontSize: 12,
        color: 'var(--muted)',
        backdropFilter: 'blur(10px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <span
          style={{
            display: 'inline-block',
            width: 8,
            height: 8,
            background: 'var(--win)',
            borderRadius: '50%',
            animation: 'pulse 2s ease-in-out infinite',
          }}
        />
        <span style={{ color: 'var(--text)', fontWeight: 600 }}>{t('live')}</span>
        <span>{t('live_on')}</span>
      </div>
      <div style={{ display: 'flex', gap: 14, fontFamily: 'monospace' }}>
        <span title="Hook contract">
          <a
            href={`${chainInfo.explorer}/address/${addresses.hook}`}
            target="_blank"
            rel="noreferrer"
            style={{ color: 'var(--safe)' }}
          >
            {shortAddr(addresses.hook)}
          </a>
        </span>
        <span>#{block?.toString() ?? '—'}</span>
      </div>
    </div>
  );
}
