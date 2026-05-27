'use client';

import { useI18n } from '@/lib/i18n';

export function LangToggle() {
  const { lang, setLang } = useI18n();
  return (
    <div
      style={{
        display: 'inline-flex',
        background: 'var(--panel)',
        border: '1px solid var(--border)',
        borderRadius: 999,
        padding: 3,
        backdropFilter: 'blur(8px)',
      }}
    >
      {(['en', 'zh'] as const).map((code) => (
        <button
          key={code}
          onClick={() => setLang(code)}
          style={{
            padding: '4px 12px',
            borderRadius: 999,
            border: 'none',
            background: lang === code ? 'var(--gold)' : 'transparent',
            color: lang === code ? '#000' : 'var(--muted)',
            fontWeight: lang === code ? 700 : 500,
            fontSize: 11,
            cursor: 'pointer',
            transition: 'all 150ms',
          }}
        >
          {code === 'en' ? 'EN' : '中'}
        </button>
      ))}
    </div>
  );
}
