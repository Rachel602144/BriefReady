import type { Metadata } from 'next';
import Link from 'next/link';
import { FoolTheCheck } from '@/components/FoolTheCheck';
import { MessageDive } from '@/components/MessageDive';
import { StarText } from '@/components/StarText';
import { Words } from '@/components/Words';
import { CLAIMS, LIES } from '@/lib/review/example';
import { DAYS_KEPT } from '@/lib/server/briefStore';
import { LINK_DAYS } from '@/lib/server/clientLinkStore';

export const metadata: Metadata = { title: 'How it works' };

const LIMITS = [
  { title: 'A real quote can still be misread.', text: 'That is why the client’s words always sit next to each point, and you can correct any label.' },
  { title: 'The backup knows less.', text: 'If the AI is busy or offline, built-in rules read the message and the page tells you so. They know common English and some Hinglish, but miss unusual wording.' },
  { title: 'It reads text only.', text: 'One pasted message at a time. It can’t read screenshots, voice notes or files.' },
  { title: 'It never suggests a price.', text: 'A price would be a guess.' },
];

const PRIVACY = [
  { title: 'What you paste', text: 'It is sent to Google’s Gemini. Google says free-tier text may be used to improve its products, so leave out names, phone numbers and private details.' },
  { title: 'Accounts, ads, trackers', text: 'There are none. Your last review stays in your own browser.' },
  { title: 'Saved briefs', text: `A brief is stored on our side only if you save it or make a client link. The link is long and random, and it works for anyone who has it. You can delete the brief at any time, and it is deleted after ${DAYS_KEPT} days without changes.` },
  { title: 'Client links', text: `The link holds the client’s message, the questions and the answers. Anyone who has it can see them and answer. You can turn it off at any time, and it is deleted after ${LINK_DAYS} days.` },
  { title: 'Limit per visitor', text: 'To limit how many reviews one visitor can run, we keep a scrambled ID, never your IP address. IDs older than 10 minutes are deleted at the next review.' },
  { title: 'Hidden orders', text: 'Text inside a message is treated as data. If it tries to give the AI orders, it is crossed out and ignored.' },
  { title: 'Server logs', text: 'They say whether the AI answered. They never include what you pasted.' },
  { title: 'AI tools we used', text: 'Mainly Claude, and also Google Gemini and Freebuff, to help plan, write and test this project.' },
];

export default function HowItWorksPage() {
  return (
    <>
      <section className="wide grid min-h-[calc(100svh-4.5rem)] items-center gap-x-10 gap-y-6 pt-4 pb-20 lg:grid-cols-[minmax(0,1fr)_minmax(0,27rem)] xl:grid-cols-[minmax(0,1fr)_minmax(0,31rem)]">
        <div>
          <h1 className="headline"><Words accent="Code decides.">AI reads.</Words></h1>
          <p className="land mt-6 max-w-xl text-xl leading-relaxed sm:text-2xl sm:leading-relaxed">A guess that looks like a fact is what ruins projects. So the AI never gets the last word here.</p>
          <p className="land mt-8"><a href="#story" className="button-main min-h-14 px-7 text-xl">Watch it get caught</a></p>
        </div>
        <div className="lg:self-start">
          <StarText tone="amber" behaviour="restless" className="text-[7rem] sm:text-[11rem] lg:text-[min(16rem,28dvh)]">{String(CLAIMS.length)}</StarText>
          <p className="on-sea mt-1 max-w-104 text-xl [text-shadow:0_1px_12px_#000] sm:text-2xl">things an AI says about one message. {LIES.length} of them are lies.</p>
        </div>
      </section>

      <MessageDive />
      <FoolTheCheck />

      <section aria-labelledby="limits" className="wide py-14 lg:py-24">
        <h2 id="limits" className="headline words-on-scroll"><Words accent="get wrong.">What it can</Words></h2>
        <ul className="mt-10 grid gap-x-16 gap-y-10 md:grid-cols-2 lg:mt-14">
          {LIMITS.map((limit) => (
            <li key={limit.title} className="max-w-xl"><h3 className="font-display text-xl lg:text-2xl">{limit.title}</h3><p className="mt-3 text-lg text-mist">{limit.text}</p></li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="privacy" className="wide pb-16 lg:pb-28">
        <h2 id="privacy" className="headline words-on-scroll"><Words accent="and AI use.">Privacy</Words></h2>
        <dl className="mt-10 border-b border-white/20 lg:mt-14">
          {PRIVACY.map((row) => (
            <div key={row.title} className="grid gap-x-12 gap-y-1.5 border-t border-white/20 py-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:py-6">
              <dt className="font-display lg:text-xl">{row.title}</dt><dd className="max-w-3xl text-lg text-mist">{row.text}</dd>
            </div>
          ))}
        </dl>
        <Link href="/#paste" className="button-main mt-12 min-h-14 px-7 text-xl">Review a message</Link>
      </section>
    </>
  );
}
