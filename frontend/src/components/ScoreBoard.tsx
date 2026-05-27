'use client';

import { useEffect, useRef, useState } from 'react';
import { useSessionStats, type Outcome } from '@/lib/sessionStats';
import { useT } from '@/lib/i18n';

const ICON: Record<Outcome, string> = {
  safe: '🛡️',
  survive: '🎉',
  bust: '💀',
};

const FLASH_COLOR: Record<Outcome, string> = {
  safe: '#6cf',
  survive: '#6f6',
  bust: '#f55',
};

export function ScoreBoard() {
  const t = useT();
  const { stats, reset } = useSessionStats();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  // Flash trigger — rebump on every successful swap.
  const [flashKey, setFlashKey] = useState(0);
  const prevTotal = useRef(stats.totalSwaps);
  useEffect(() => {
    if (stats.totalSwaps > prevTotal.current) setFlashKey((k) => k + 1);
    prevTotal.current = stats.totalSwaps;
  }, [stats.totalSwaps]);

  const lastOutcome: Outcome | undefined = stats.history[stats.history.length - 1];
  const flashColor = lastOutcome ? FLASH_COLOR[lastOutcome] : 'var(--gold)';

  // Avoid hydration mismatch: don't render numbers until after mount.
  if (!mounted || stats.totalSwaps === 0) {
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
          textAlign: 'center',
        }}
      >
        📊 {t('sb_empty')}
      </div>
    );
  }

  const savedPips = stats.counterfactualPips - stats.totalFeePips;
  const savedBps = (savedPips / 100).toFixed(1);
  const savedSign = savedPips > 0 ? '+' : savedPips < 0 ? '-' : '';
  const savedColor =
    savedPips > 0 ? 'var(--win)' : savedPips < 0 ? 'var(--bust)' : 'var(--muted)';
  const savedPct =
    stats.counterfactualPips > 0
      ? ((savedPips / stats.counterfactualPips) * 100).toFixed(0)
      : '0';

  const padded: (Outcome | null)[] = [...stats.history];
  while (padded.length < 12) padded.unshift(null);

  return (
    <div
      key={flashKey}
      style={{
        padding: 14,
        background:
          'linear-gradient(135deg, rgba(102,255,102,0.06) 0%, rgba(255,184,69,0.06) 100%)',
        border: '1px solid var(--border-strong)',
        borderRadius: 12,
        marginBottom: 14,
        backdropFilter: 'blur(10px)',
        // CSS custom property consumed by the @keyframes
        ['--flash-color' as string]: flashColor,
        animation: flashKey > 0 ? 'cardFlash 2.5s ease-out' : undefined,
        willChange: 'transform, box-shadow, border-color',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 10,
        }}
      >
        <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text)' }}>
          📊 {t('sb_title')}
        </div>
        <button
          onClick={reset}
          style={{
            padding: '3px 10px',
            background: 'transparent',
            color: 'var(--muted)',
            border: '1px solid var(--border)',
            borderRadius: 999,
            fontSize: 10,
            cursor: 'pointer',
          }}
          title={t('sb_reset')}
        >
          ↻ {t('sb_reset')}
        </button>
      </div>

      {/* Top row: counts */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8, marginBottom: 10 }}>
        <Cell label={t('sb_total')} value={String(stats.totalSwaps)} />
        <Cell label="🛡️" value={String(stats.safeCount)} hint={t('sb_safe')} />
        <Cell label="🎰" value={String(stats.riskyCount)} hint={t('sb_risky')} />
      </div>

      {/* Saved card — the dopamine line */}
      <div
        style={{
          padding: 12,
          background: 'rgba(0,0,0,0.35)',
          borderRadius: 10,
          marginBottom: 10,
          textAlign: 'center',
        }}
      >
        <div style={{ fontSize: 10, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
          {savedPips >= 0 ? t('sb_saved_label') : t('sb_lost_label')}
        </div>
        <div
          key={`saved-${flashKey}`}
          style={{
            fontSize: 26,
            fontWeight: 800,
            color: savedColor,
            margin: '4px 0',
            display: 'inline-block',
            animation: flashKey > 0 ? 'numberJump 600ms ease-out' : undefined,
          }}
        >
          {savedSign}
          {Math.abs(Number(savedBps))} bps
          <span style={{ fontSize: 14, marginLeft: 8, opacity: 0.8 }}>({savedSign}{Math.abs(Number(savedPct))}%)</span>
        </div>
        <div style={{ fontSize: 10, color: 'var(--muted)' }}>
          {t('sb_paid')}: <b style={{ color: 'var(--text)' }}>{(stats.totalFeePips / 100).toFixed(1)} bps</b>
          {' · '}
          {t('sb_counterfactual')}: <b style={{ color: 'var(--text)' }}>
            {(stats.counterfactualPips / 100).toFixed(1)} bps
          </b>
        </div>
      </div>

      {/* History strip + streak */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <div style={{ display: 'flex', gap: 4, fontSize: 18, lineHeight: 1 }}>
          {padded.map((o, i) => (
            <span
              key={i}
              style={{
                opacity: o == null ? 0.15 : 1,
                filter: o == null ? 'grayscale(1)' : 'none',
              }}
              title={o ?? ''}
            >
              {o ? ICON[o] : '⬜'}
            </span>
          ))}
        </div>
        <div style={{ fontSize: 11, color: 'var(--muted)', textAlign: 'right', whiteSpace: 'nowrap' }}>
          🔥 <b style={{ color: 'var(--gold)' }}>{stats.currentStreak}</b>{' '}
          <span style={{ opacity: 0.6 }}>/ {t('sb_best')} {stats.bestStreak}</span>
        </div>
      </div>
    </div>
  );
}

function Cell({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div
      style={{
        padding: 8,
        background: 'rgba(0,0,0,0.25)',
        borderRadius: 8,
        textAlign: 'center',
      }}
      title={hint}
    >
      <div style={{ fontSize: 11, color: 'var(--muted)' }}>{label}</div>
      <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--text)' }}>{value}</div>
    </div>
  );
}
