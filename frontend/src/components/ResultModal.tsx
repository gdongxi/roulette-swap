'use client';

import { Dice, type DiceKind } from './Dice';
import { useT } from '@/lib/i18n';

export type Result = { risky: boolean; bust: boolean; feePips: number };

function resultKind(r: Result): DiceKind {
  if (!r.risky) return 'safe';
  return r.bust ? 'bust' : 'survive';
}

function tweetText(kind: DiceKind, feePips: number): string {
  const bps = (feePips / 100).toFixed(2);
  if (kind === 'bust')
    return `I just paid ${bps} bps on a Risky swap via @XLayerOfficial RouletteSwap 💀\n\nPick your fee. Or pick your luck.`;
  if (kind === 'survive')
    return `Just took home a ${bps} bps Risky swap on @XLayerOfficial RouletteSwap 🎰\n\nPick your fee. Or pick your luck.`;
  return `Safe-swapped on @XLayerOfficial RouletteSwap (${bps} bps).\n\nPick your fee. Or pick your luck.`;
}

export function ResultModal({ result, onClose }: { result: Result | null; onClose: () => void }) {
  const t = useT();
  if (!result) return null;

  const kind = resultKind(result);
  const tweetUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(tweetText(kind, result.feePips))}`;
  const accent = kind === 'bust' ? 'var(--bust)' : kind === 'survive' ? 'var(--win)' : 'var(--safe)';
  const bps = (result.feePips / 100).toFixed(2);
  const titleText =
    kind === 'safe'
      ? `${t('modal_safe_title')} — ${bps} ${t('modal_bps_suffix')}`
      : kind === 'survive'
      ? `${t('modal_survive_title')} ${bps} ${t('modal_bps_suffix')}`
      : `${t('modal_bust_title')} 💀 ${bps} ${t('modal_bps_suffix')}`;

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,.8)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 999,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: 'var(--panel-solid)',
          border: `1px solid ${accent}`,
          padding: 32,
          borderRadius: 12,
          minWidth: 340,
          maxWidth: '90vw',
        }}
      >
        <Dice kind={kind} />
        <h2 style={{ textAlign: 'center', margin: '20px 0 8px', color: accent }}>{titleText}</h2>
        <p style={{ textAlign: 'center', color: 'var(--muted)', margin: '0 0 24px', fontSize: 12 }}>
          {t('modal_fee_label')} <code>{result.feePips}</code> {t('modal_pips_suffix')} (
          {bps} {t('modal_bps_suffix')})
        </p>
        <div style={{ display: 'flex', gap: 8 }}>
          <a
            href={tweetUrl}
            target="_blank"
            rel="noreferrer"
            style={{
              flex: 1,
              padding: 12,
              background: '#1d9bf0',
              color: '#fff',
              borderRadius: 8,
              textAlign: 'center',
              textDecoration: 'none',
              fontWeight: 600,
            }}
          >
            {t('share_on_x')}
          </a>
          <button
            onClick={onClose}
            style={{
              flex: 1,
              padding: 12,
              background: 'var(--panel-solid)',
              color: 'var(--text)',
              border: `1px solid var(--border)`,
              borderRadius: 8,
              cursor: 'pointer',
            }}
          >
            {t('close')}
          </button>
        </div>
      </div>
    </div>
  );
}
