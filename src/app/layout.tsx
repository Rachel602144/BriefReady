import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { SkyBackground } from '@/components/SkyBackground';
import './globals.css';

const hanken = localFont({ src: [{ path: '../fonts/hanken-grotesk.woff2', weight: '100 900' }], variable: '--font-hanken', display: 'swap' });
const unbounded = localFont({ src: [{ path: '../fonts/unbounded-700.woff2', weight: '700' }], variable: '--font-unbounded', display: 'swap' });

export const metadata: Metadata = {
  title: { default: 'BriefReady', template: '%s | BriefReady' },
  description: 'Paste a client’s message. See what is agreed, what is vague and what to ask, with the client’s own words as proof.',
  robots: { index: true, follow: true },
};
export const viewport: Viewport = { themeColor: '#050817' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${hanken.variable} ${unbounded.variable}`}>
      <body className="flex min-h-dvh flex-col">
        <SkyBackground />
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-white focus:p-3 focus:text-ink">Skip to the main part</a>
        <header>
          <nav aria-label="Site" className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
            {/* A plain link, so clicking the name always starts from a fresh page. */}
            <Link href="/" className="font-display text-xl">BriefReady</Link>
            <Link href="/how-it-works" className="rounded px-2 py-2 font-semibold underline-offset-4 hover:underline">How it works</Link>
          </nav>
        </header>
        <main id="main" className="flex-1">{children}</main>
        <footer className="border-t border-white/15 py-6 text-[0.9375rem] text-mist">
          <div className="mx-auto flex max-w-7xl flex-wrap justify-between gap-x-8 gap-y-2 px-4 sm:px-6">
            <p>Built by team AICA for HackTheFuture: Rachel Patni, Eldo John Giby and Ambuj Mishra.</p>
            <p><Link href="/how-it-works#privacy" className="underline underline-offset-4">Privacy, limits and AI use</Link></p>
          </div>
        </footer>
      </body>
    </html>
  );
}
