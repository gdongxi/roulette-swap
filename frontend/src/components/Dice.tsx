'use client';

import { motion } from 'framer-motion';

export type DiceKind = 'safe' | 'survive' | 'bust';

const EMOJI: Record<DiceKind, string> = {
  safe: '🛡️',
  survive: '🎉',
  bust: '💀',
};

export function Dice({ kind }: { kind: DiceKind }) {
  return (
    <motion.div
      key={`${kind}-${Date.now()}`}
      initial={{ scale: 0, rotate: -180 }}
      animate={{ scale: 1, rotate: 720 }}
      transition={{ type: 'spring', duration: 1.2 }}
      style={{ fontSize: 96, textAlign: 'center', userSelect: 'none' }}
    >
      {EMOJI[kind]}
    </motion.div>
  );
}
