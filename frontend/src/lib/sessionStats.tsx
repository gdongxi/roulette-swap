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

/** Per-swap outcome encoded for the scoreboard history. */
export type Outcome = 'safe' | 'survive' | 'bust';

export type SessionStats = {
  totalSwaps: number;
  safeCount: number;
  riskyCount: number;
  surviveCount: number;
  bustCount: number;
  /** Sum of feePips actually paid across all swaps. */
  totalFeePips: number;
  /** Counterfactual: what fees would have been if every swap were Safe (3000 pips each). */
  counterfactualPips: number;
  /** Last 12 outcomes — newest last. */
  history: Outcome[];
  /** Current consecutive Risky-survives. Resets on bust or Safe. */
  currentStreak: number;
  /** Best streak observed this session. */
  bestStreak: number;
};

const EMPTY: SessionStats = {
  totalSwaps: 0,
  safeCount: 0,
  riskyCount: 0,
  surviveCount: 0,
  bustCount: 0,
  totalFeePips: 0,
  counterfactualPips: 0,
  history: [],
  currentStreak: 0,
  bestStreak: 0,
};

const SAFE_FEE_PIPS = 3000;
const HISTORY_CAP = 12;
const STORAGE_KEY = 'roulette-session-stats-v1';

type Ctx = {
  stats: SessionStats;
  record: (params: { risky: boolean; bust: boolean; feePips: number }) => void;
  reset: () => void;
};

const SessionStatsCtx = createContext<Ctx | null>(null);

function classify({ risky, bust }: { risky: boolean; bust: boolean }): Outcome {
  if (!risky) return 'safe';
  return bust ? 'bust' : 'survive';
}

function loadStored(): SessionStats {
  if (typeof window === 'undefined') return EMPTY;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return EMPTY;
    const parsed = JSON.parse(raw) as SessionStats;
    // Defensive: ensure all fields exist (forward compat).
    return { ...EMPTY, ...parsed, history: Array.isArray(parsed.history) ? parsed.history : [] };
  } catch {
    return EMPTY;
  }
}

export function SessionStatsProvider({ children }: { children: ReactNode }) {
  // Always start with EMPTY on first paint to keep SSR + first client paint identical.
  const [stats, setStats] = useState<SessionStats>(EMPTY);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setStats(loadStored());
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!mounted) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(stats));
    } catch {
      // ignore
    }
  }, [stats, mounted]);

  const record = useCallback(
    ({ risky, bust, feePips }: { risky: boolean; bust: boolean; feePips: number }) => {
      setStats((prev) => {
        const outcome = classify({ risky, bust });
        const nextHistory = [...prev.history, outcome].slice(-HISTORY_CAP);
        const isRiskySurvive = outcome === 'survive';
        const newCurrent = isRiskySurvive ? prev.currentStreak + 1 : 0;
        return {
          totalSwaps: prev.totalSwaps + 1,
          safeCount: prev.safeCount + (risky ? 0 : 1),
          riskyCount: prev.riskyCount + (risky ? 1 : 0),
          surviveCount: prev.surviveCount + (isRiskySurvive ? 1 : 0),
          bustCount: prev.bustCount + (outcome === 'bust' ? 1 : 0),
          totalFeePips: prev.totalFeePips + feePips,
          counterfactualPips: prev.counterfactualPips + SAFE_FEE_PIPS,
          history: nextHistory,
          currentStreak: newCurrent,
          bestStreak: Math.max(prev.bestStreak, newCurrent),
        };
      });
    },
    [],
  );

  const reset = useCallback(() => setStats(EMPTY), []);

  const value = useMemo<Ctx>(() => ({ stats, record, reset }), [stats, record, reset]);
  return <SessionStatsCtx.Provider value={value}>{children}</SessionStatsCtx.Provider>;
}

export function useSessionStats(): Ctx {
  const ctx = useContext(SessionStatsCtx);
  if (!ctx) throw new Error('useSessionStats must be used inside <SessionStatsProvider>');
  return ctx;
}
