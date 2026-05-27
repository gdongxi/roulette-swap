'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

export type Lang = 'en' | 'zh';

type Dict = Record<string, { en: string; zh: string }>;

const DICT: Dict = {
  tagline_pick: { en: 'Pick your fee.', zh: '挑你的费用。' },
  tagline_luck: { en: 'Or pick your luck.', zh: '或者赌你的运气。' },
  sub_one_liner: {
    en: 'A Uniswap v4 Hook on X Layer where every swap is a coin flip you opt into.',
    zh: 'X Layer 上的 Uniswap v4 Hook —— 每笔 swap 都是你自愿参与的硬币翻转。',
  },

  stat_safe_label:    { en: 'Safe',            zh: '稳健' },
  stat_survive_label: { en: 'Risky · Survive', zh: '冒险 · 幸存' },
  stat_bust_label:    { en: 'Risky · Bust',    zh: '冒险 · 爆头' },
  stat_safe_sub:      { en: '100% chance',     zh: '100% 触发' },
  stat_survive_sub:   { en: '5/6 chance',      zh: '5/6 概率' },
  stat_bust_sub:      { en: '1/6 chance',      zh: '1/6 概率' },
  ev_identity_pre:    { en: 'E[Safe] = E[Risky] = ',  zh: 'E[稳健] = E[冒险] = ' },
  ev_identity_post:   {
    en: ' · LPs are EV-neutral by construction',
    zh: ' · LP 期望收益完全相等',
  },

  live: { en: 'Live', zh: '在线' },
  live_on: { en: 'on X Layer Testnet', zh: '运行在 X Layer 测试网' },

  mode_safe_title: { en: 'Safe', zh: '稳健' },
  mode_safe_sub:   { en: 'flat 30 bps', zh: '固定 30 bps' },
  mode_risky_title:{ en: 'Risky', zh: '冒险' },
  mode_risky_sub:  { en: '5/6 of 5 bps · 1/6 of 155 bps', zh: '5/6 概率 5 bps · 1/6 概率 155 bps' },

  connect_wallet: { en: 'Connect Wallet', zh: '连接钱包' },
  connecting:     { en: 'Connecting…',    zh: '连接中…' },
  disconnect:     { en: 'disconnect',     zh: '断开' },

  empty_state:    { en: '👋 Connect a wallet to start', zh: '👋 连接钱包开始体验' },
  mint_btn:       { en: '1. Mint 1000 of each', zh: '1. 各铸 1000 测试币' },
  approve_btn:    { en: '2. Approve router',    zh: '2. 授权 router' },
  minting:        { en: 'Minting…', zh: '铸造中…' },

  swap_safe:      { en: '🛡️ Safe Swap',  zh: '🛡️ 稳健 Swap' },
  swap_risky:     { en: '🎰 Risky Swap', zh: '🎰 冒险 Swap' },
  swap_pending:   { en: '⏳ Pending…',   zh: '⏳ 等待确认…' },

  modal_safe_title:    { en: 'Safe swap',         zh: '稳健 Swap' },
  modal_survive_title: { en: 'You survived!',     zh: '你幸存了！' },
  modal_bust_title:    { en: 'Bust',              zh: '爆头' },
  modal_bps_suffix:    { en: 'bps',               zh: '基点' },
  modal_fee_label:     { en: 'Fee paid to LP:',   zh: '支付给 LP 的费用：' },
  modal_pips_suffix:   { en: 'pips',              zh: 'pips' },
  share_on_x:          { en: 'Share on X',        zh: '分享到 X' },
  close:               { en: 'Close',             zh: '关闭' },

  footer: {
    en: 'Built for the OKX X Layer · Hook the Future hackathon · 2026',
    zh: '为 OKX X Layer · Hook the Future 黑客松而做 · 2026',
  },

  // Scoreboard
  sb_empty: {
    en: 'Make your first swap to start tracking',
    zh: '完成第一笔 swap 开启战绩追踪',
  },
  sb_title:           { en: 'Beat the House',         zh: '挑战庄家' },
  sb_reset:           { en: 'Reset',                  zh: '重置' },
  sb_total:           { en: 'Total',                  zh: '总数' },
  sb_safe:            { en: 'Safe swaps',             zh: '稳健次数' },
  sb_risky:           { en: 'Risky swaps',            zh: '冒险次数' },
  sb_saved_label:     { en: 'You saved',              zh: '净省下' },
  sb_lost_label:      { en: 'You lost',               zh: '净亏损' },
  sb_paid:            { en: 'Paid',                   zh: '实付' },
  sb_counterfactual:  { en: 'If all Safe',            zh: '若全选稳健' },
  sb_best:            { en: 'best',                   zh: '历史最高' },
};

type Ctx = { lang: Lang; t: (k: keyof typeof DICT) => string; setLang: (l: Lang) => void };
const I18nCtx = createContext<Ctx | null>(null);

const STORAGE_KEY = 'roulette-lang';

export function I18nProvider({ children }: { children: ReactNode }) {
  // Always render with 'en' on first paint to keep SSR + first client paint
  // identical; pick up the stored preference only after mount.
  const [lang, setLangState] = useState<Lang>('en');

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(STORAGE_KEY);
      if (stored === 'en' || stored === 'zh') setLangState(stored);
      else if (typeof navigator !== 'undefined' && navigator.language?.toLowerCase().startsWith('zh')) {
        setLangState('zh');
      }
    } catch {
      // localStorage unavailable, ignore
    }
  }, []);

  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    try {
      window.localStorage.setItem(STORAGE_KEY, l);
    } catch {
      // ignore
    }
  }, []);

  const value = useMemo<Ctx>(
    () => ({
      lang,
      setLang,
      t: (k) => DICT[k]?.[lang] ?? String(k),
    }),
    [lang, setLang],
  );

  return <I18nCtx.Provider value={value}>{children}</I18nCtx.Provider>;
}

export function useI18n(): Ctx {
  const ctx = useContext(I18nCtx);
  if (!ctx) throw new Error('useI18n must be used inside <I18nProvider>');
  return ctx;
}

export function useT() {
  return useI18n().t;
}
