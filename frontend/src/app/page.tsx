'use client';

import { ConnectButton } from '@/components/ConnectButton';
import { useState } from 'react';
import { SwapPanel } from '@/components/SwapPanel';
import { PoolStats } from '@/components/PoolStats';

export const dynamic = 'force-dynamic';

export default function Home() {
  const [risky, setRisky] = useState(false);
  return (
    <main style={{ maxWidth: 560, margin: '40px auto 80px', padding: 24 }}>
      <header
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 8,
        }}
      >
        <h1
          style={{
            margin: 0,
            fontSize: 28,
            fontWeight: 800,
            letterSpacing: '-0.02em',
            background: 'linear-gradient(135deg, #ffb845 0%, #ff5555 50%, #b464ff 100%)',
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
            backgroundClip: 'text',
            animation: 'glow 4s ease-in-out infinite',
          }}
        >
          🎰 RouletteSwap
        </h1>
        <ConnectButton />
      </header>

      <p
        style={{
          color: 'var(--text)',
          fontSize: 18,
          fontWeight: 500,
          margin: '4px 0 4px',
          letterSpacing: '-0.01em',
        }}
      >
        Pick your fee. <span style={{ color: 'var(--gold)' }}>Or pick your luck.</span>
      </p>
      <p style={{ color: 'var(--muted)', fontSize: 13, margin: '0 0 24px' }}>
        A Uniswap v4 Hook on X Layer where every swap is a coin flip you opt into.
      </p>

      {/* EV math hero card — the actual selling pitch */}
      <div
        style={{
          padding: 16,
          marginBottom: 16,
          background:
            'linear-gradient(135deg, rgba(255,184,69,0.10) 0%, rgba(180,100,255,0.10) 100%)',
          border: '1px solid var(--border-strong)',
          borderRadius: 12,
          backdropFilter: 'blur(10px)',
        }}
      >
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12, marginBottom: 8 }}>
          <Stat label="Safe" value="30 bps" sub="100% chance" color="var(--safe)" />
          <Stat label="Risky · Survive" value="5 bps" sub="5/6 chance" color="var(--win)" />
          <Stat label="Risky · Bust" value="155 bps" sub="1/6 chance" color="var(--bust)" />
        </div>
        <div style={{ fontSize: 12, color: 'var(--muted)', textAlign: 'center', marginTop: 12 }}>
          E[Safe] = E[Risky] = <b style={{ color: 'var(--gold)' }}>30 bps</b> · LPs are EV-neutral by
          construction
        </div>
      </div>

      <PoolStats />

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 16 }}>
        <ModeButton
          active={!risky}
          accent="var(--safe)"
          onClick={() => setRisky(false)}
          title="Safe"
          sub="flat 30 bps"
          icon="🛡️"
        />
        <ModeButton
          active={risky}
          accent="var(--risky)"
          onClick={() => setRisky(true)}
          title="Risky"
          sub="5/6 of 5 bps · 1/6 of 155 bps"
          icon="🎲"
        />
      </div>

      <SwapPanel risky={risky} />

      <footer style={{ marginTop: 32, textAlign: 'center', color: 'var(--muted)', fontSize: 11 }}>
        Built for the OKX X Layer · Hook the Future hackathon · 2026
      </footer>
    </main>
  );
}

function Stat({
  label,
  value,
  sub,
  color,
}: {
  label: string;
  value: string;
  sub: string;
  color: string;
}) {
  return (
    <div
      style={{
        padding: 10,
        borderRadius: 8,
        background: 'rgba(0,0,0,0.3)',
        border: '1px solid var(--border)',
        textAlign: 'center',
      }}
    >
      <div style={{ fontSize: 10, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
        {label}
      </div>
      <div style={{ fontSize: 18, fontWeight: 700, color, margin: '4px 0' }}>{value}</div>
      <div style={{ fontSize: 10, color: 'var(--muted)' }}>{sub}</div>
    </div>
  );
}

function ModeButton({
  active,
  accent,
  onClick,
  title,
  sub,
  icon,
}: {
  active: boolean;
  accent: string;
  onClick: () => void;
  title: string;
  sub: string;
  icon: string;
}) {
  return (
    <button
      onClick={onClick}
      style={{
        padding: 16,
        borderRadius: 12,
        border: `1px solid ${active ? accent : 'var(--border)'}`,
        background: active
          ? `linear-gradient(135deg, ${accent}1f, ${accent}0a)`
          : 'rgba(20,20,32,0.5)',
        color: active ? accent : '#bbb',
        cursor: 'pointer',
        fontWeight: active ? 700 : 500,
        transition: 'all 200ms',
        backdropFilter: 'blur(8px)',
        boxShadow: active ? `0 0 24px ${accent}33` : 'none',
        textAlign: 'left',
      }}
    >
      <div style={{ fontSize: 16, marginBottom: 2 }}>
        {icon} {title}
      </div>
      <div style={{ fontSize: 11, opacity: 0.8, fontWeight: 400 }}>{sub}</div>
    </button>
  );
}
