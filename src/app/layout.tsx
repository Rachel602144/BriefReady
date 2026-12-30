import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { SkyBackground } from '@/components/SkyBackground';
import { PLAIN_START_SCRIPT } from '@/lib/sky/breakPage';
import './globals.css';

const hanken = localFont({ src: [{ path: '../fonts/hanken-grotesk.woff2', weight: '100 900' }], variable: '--font-hanken', display: 'swap' });
const unbounded = localFont({ src: [{ path: '../fonts/unbounded-700.woff2', weight: '700' }], variable: '--font-unbounded', display: 'swap' });
/** The main file has no rupee sign, so that one comes from its own small file. */
const rupee = localFont({ src: '../fonts/unbounded-rupee.woff2', weight: '700', variable: '--font-rupee', display: 'swap', adjustFontFallback: false, declarations: [{ prop: 'unicode-range', value: 'U+20B9' }] });

export const metadata: Metadata = {
  title: { default: 'BriefReady', template: '%s | BriefReady' },
  description: 'Paste a client’s message. See what is agreed, what is vague and what to ask, with the client’s own words as proof.',
  robots: { index: true, follow: true },
};
export const viewport: Viewport = { themeColor: '#050817' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${hanken.variable} ${unbounded.variable} ${rupee.variable}`} suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: PLAIN_START_SCRIPT }} /></head>
      <body className="flex min-h-dvh flex-col">
        <SkyBackground />
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-white focus:p-3 focus:text-ink">Skip to the main part</a>
        <header data-plain-part>
          <nav aria-label="Site" className="wide flex items-center justify-between gap-4 py-3">
            {/* A plain link, so clicking the name always starts from a fresh page. */}
            <Link href="/" data-plain-item className="font-display text-xl">BriefReady</Link>
            <span className="flex items-center gap-x-4 sm:gap-x-6">
              <Link href="/how-it-works" data-plain-item className="rounded px-2 py-2 font-semibold underline-offset-4 hover:underline">How it works</Link>
              <Link href="/#paste" data-plain-item className="header-start button-main max-sm:hidden">Review a message</Link>
            </span>
          </nav>
        </header>
        <main id="main" className="flex-1">{children}</main>
        <div aria-hidden="true" className="progress" />
        <footer className="border-t border-white/15 py-6 text-[0.9375rem] text-mist">
          <div className="wide flex flex-wrap justify-between gap-x-8 gap-y-2">
            <p>Built by team AICA for HackTheFuture: Rachel Patni, Eldo John Giby and Ambuj Mishra.</p>
            <p><Link href="/how-it-works#privacy" className="underline underline-offset-4">Privacy, limits and AI use</Link></p>
          </div>
        </footer>
      </body>
    </html>
  );
}
