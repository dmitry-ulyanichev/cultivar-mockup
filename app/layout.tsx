import type { ReactNode } from 'react';
import Link from 'next/link';
import './globals.css';

export const metadata = {
  title: {
    default: 'StrainYard',
    template: '%s · StrainYard',
  },
  description:
    'Data-first cannabis seed discovery and strain comparison for home growers.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-dvh bg-ink-950 font-sans text-mist-50 antialiased">
        <header className="border-b border-white/10">
          <nav className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-6 px-6">
            <Link
              href="/"
              className="font-display text-lg font-bold tracking-tight"
            >
              StrainYard
            </Link>
            <div className="flex items-center gap-6 text-sm text-mist-400">
              <Link href="/finder" className="hover:text-mist-100">
                Strain finder
              </Link>
              <Link href="/account" className="hover:text-mist-100">
                Account
              </Link>
            </div>
          </nav>
        </header>

        {children}

        <footer className="border-t border-white/10">
          <div className="mx-auto w-full max-w-6xl px-6 py-6 text-xs text-mist-600">
            StrainYard · grower-reported catalog
          </div>
        </footer>
      </body>
    </html>
  );
}
