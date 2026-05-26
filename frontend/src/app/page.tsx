'use client';

import { ConnectButton } from '@/components/ConnectButton';
import { useState } from 'react';
import { SwapPanel } from '@/components/SwapPanel';
import { PoolStats } from '@/components/PoolStats';

export const dynamic = 'force-dynamic';

export default function Home() {
  const [risky, setRisky] = useState(false);
  return (
    <main style={{ maxWidth: 520, margin: '60px auto', padding: 24 }}>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h1 style={{ margin: 0 }}>🎰 RouletteSwap</h1>
        <ConnectButton />
      </header>
      <p style={{ color: 'var(--muted)', fontStyle: 'italic', margin: '16px 0 24px' }}>
        Pick your fee. Or pick your luck.
      </p>
      <PoolStats />
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 16 }}>
        <button
          onClick={() => setRisky(false)}
          style={{
            padding: 14,
            borderRadius: 8,
            border: `1px solid ${!risky ? 'var(--safe)' : 'var(--border)'}`,
            background: !risky ? 'rgba(102,204,255,.1)' : 'var(--panel)',
            color: !risky ? 'var(--safe)' : '#ccc',
            cursor: 'pointer',
            fontWeight: !risky ? 600 : 400,
          }}
        >
          <div>Safe</div>
          <div style={{ fontSize: 11, opacity: 0.8 }}>flat 30 bps</div>
        </button>
        <button
          onClick={() => setRisky(true)}
          style={{
            padding: 14,
            borderRadius: 8,
            border: `1px solid ${risky ? 'var(--risky)' : 'var(--border)'}`,
            background: risky ? 'rgba(255,85,85,.1)' : 'var(--panel)',
            color: risky ? 'var(--risky)' : '#ccc',
            cursor: 'pointer',
            fontWeight: risky ? 600 : 400,
          }}
        >
          <div>Risky 🎲</div>
          <div style={{ fontSize: 11, opacity: 0.8 }}>5/6 of 5 bps · 1/6 of 155 bps</div>
        </button>
      </div>
      <SwapPanel risky={risky} />
    </main>
  );
}
