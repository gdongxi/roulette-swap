'use client';

import { useAccount, useConnect, useDisconnect } from 'wagmi';

export function ConnectButton() {
  const { address, isConnected } = useAccount();
  const { connectors, connect, isPending } = useConnect();
  const { disconnect } = useDisconnect();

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
        {address.slice(0, 6)}…{address.slice(-4)} · disconnect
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
      {isPending ? 'Connecting…' : 'Connect Wallet'}
    </button>
  );
}
