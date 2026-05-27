import type { Metadata } from 'next';
import './globals.css';
import { Providers } from './providers';

export const metadata: Metadata = {
  title: 'RouletteSwap',
  description: 'Pick your fee. Or pick your luck.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <div className="bg-deco" aria-hidden="true">
          <span>🎰</span>
          <span>🎲</span>
          <span>💀</span>
          <span>🃏</span>
        </div>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
