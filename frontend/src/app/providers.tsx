'use client';

import { WagmiProvider } from 'wagmi';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { wagmiConfig } from '@/lib/wagmi';
import { I18nProvider } from '@/lib/i18n';
import { SessionStatsProvider } from '@/lib/sessionStats';
import { ReactNode, useState } from 'react';

export function Providers({ children }: { children: ReactNode }) {
  const [qc] = useState(() => new QueryClient());
  return (
    <WagmiProvider config={wagmiConfig}>
      <QueryClientProvider client={qc}>
        <I18nProvider>
          <SessionStatsProvider>{children}</SessionStatsProvider>
        </I18nProvider>
      </QueryClientProvider>
    </WagmiProvider>
  );
}
