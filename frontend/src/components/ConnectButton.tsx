'use client';

import { useEffect, useState } from 'react';
import { useAccount, useConnect, useDisconnect } from 'wagmi';
import { useT } from '@/lib/i18n';

export function ConnectButton() {
  const t = useT();
  const { address, isConnected } = useAccount();
  const { connectors, connect, isPending } = useConnect();
  const { disconnect } = useDisconnect();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  // Until hydration completes, render the unconnected state so SSR HTML matches.
  if (!mounted) {
    return (
      <button
        disabled
        style={{
          padding: '8px 14px',
          background: 'var(--safe)',
          color: '#000',
          border: 'none',
          borderRadius: 8,
          fontWeight: 600,
          opacity: 0.5,
        }}
      >
        {t('connect_wallet')}
      </button>
    );
  }

  if (isConnected && address) {
    return (
      <button
        onClick={() => disconnect()}
        style={{
          padding: '8px 14px',
          background: 'var(--panel)',
          color: 'var(--text)',
          border: '1px solid var(--border)',
          borderRadius: 8,
          cursor: 'pointer',
          fontSize: 12,
          fontFamily: 'monospace',
        }}
      >
        {address.slice(0, 6)}…{address.slice(-4)} · {t('disconnect')}
      </button>
    );
  }

  const injected = connectors[0];
  return (
    <button
      onClick={() => injected && connect({ connector: injected })}
      disabled={isPending || !injected}
      style={{
        padding: '8px 14px',
        background: 'var(--safe)',
        color: '#000',
        border: 'none',
        borderRadius: 8,
        cursor: 'pointer',
        fontWeight: 600,
      }}
    >
      {isPending ? t('connecting') : t('connect_wallet')}
    </button>
  );
}
