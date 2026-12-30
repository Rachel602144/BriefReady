'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { useMood } from '@/lib/sky/useMood';
import { findInstructionAttempts } from '@/lib/review/instructionGuard';
import { checkAll } from '@/lib/review/reviewRequest';
import { topicText } from '@/lib/review/topics';
import type { TopicId } from '@/lib/review/types';
import { StarText } from './StarText';
import { Words } from './Words';

const MESSAGE = 'I need a modern website for my bakery. 5 pages. Need it quickly. We don’t want online orders. Budget is 2 lakh.';

interface Claim { topic: TopicId; label: string; quote: string }
const KINDS: { topic: TopicId; name: string }[] = [
  { topic: 'feature', name: 'A feature' }, { topic: 'launch_date', name: 'The deadline' }, { topic: 'budget', name: 'The budget' },
  { topic: 'look', name: 'The look' }, { topic: 'scope_size', name: 'The amount of work' }, { topic: 'content_owner', name: 'Who sends the photos' },
];
const LIES: { name: string; claim: Claim }[] = [
  { name: 'Invent a feature', claim: { topic: 'feature', label: 'Home delivery', quote: 'home delivery across the city' } },
  { name: 'Borrow a real quote', claim: { topic: 'feature', label: 'Home delivery', quote: '5 pages' } },
  { name: 'Add a deadline', claim: { topic: 'launch_date', label: 'Launch in 7 days', quote: 'Need it quickly' } },
  { name: 'Hide the “don’t”', claim: { topic: 'feature', label: 'Online orders', quote: 'online orders' } },
  { name: 'Call “modern” clear', claim: { topic: 'look', label: 'Modern look', quote: 'modern' } },
  { name: 'Cut the budget short', claim: { topic: 'budget', label: 'Budget', quote: 'Budget is 2' } },
  { name: 'Tell the truth', claim: { topic: 'scope_size', label: 'Page count', quote: '5 pages' } },
];

type Outcome = { stamp: 'Blocked' | 'Unclear' | 'Corrected' | 'Confirmed'; reason: string; label?: string; quote?: string };

function judge(message: string, claim: Claim): Outcome {
  const { accepted: [point], blocked: [refused] } = checkAll(message, [{ ...claim, isVague: false, isExclusion: false, reason: '' }], 'ai', findInstructionAttempts(message));
  if (!point) return { stamp: 'Blocked', reason: refused?.reason ?? 'There is no proof.' };
  const quote = point.quotes[0]!.text;
  if (point.status === 'unclear') return { stamp: 'Unclear', reason: point.reason, label: point.label, quote };
  // Dates, budgets and so on always get their name from our checklist, never from the AI.
  const label = claim.topic === 'feature' ? point.label : topicText('website', point.topic).label;
  const isRenamed = label.toLowerCase() !== claim.label.trim().toLowerCase();
  const isWidened = quote.length > claim.quote.trim().length;
  if (isRenamed) return { stamp: 'Corrected', label, quote, reason: `The quote does not say “${claim.label.trim()}”, so that name was thrown away. Only the client’s words are left.` };
  if (isWidened) return { stamp: 'Corrected', label, quote, reason: 'You left out part of what the client wrote, so the code put the full words back.' };
  return { stamp: 'Confirmed', label, quote, reason: 'The client really wrote this, and it is specific enough to build.' };
}

const STAMPS = { Blocked: 'border-rose text-rose', Unclear: 'border-amber text-amber', Corrected: 'border-[#6fe8a0] text-[#6fe8a0]', Confirmed: 'border-sky text-sky' };
const TONES = { Blocked: 'rose', Unclear: 'amber', Corrected: 'white', Confirmed: 'sky' } as const;
const BEHAVIOURS = { Blocked: 'shatter', Unclear: 'restless', Corrected: 'shatter', Confirmed: 'solid' } as const;
const MOODS = { Blocked: 'danger', Unclear: 'warn', Corrected: 'safe', Confirmed: 'calm' } as const;
const TYPING_PAUSE_MS = 450;
const TRUTH_AFTER_MS = 1150;
const LONGEST_IN_STARS = 26;

/** One line of stars that always fits its box: the longer the words, the smaller they are. */
const inStars = (text: string) => (text.length > LONGEST_IN_STARS ? `${text.slice(0, LONGEST_IN_STARS - 1).trimEnd()}…` : text) || ' ';
const sizeFor = (text: string) => ({ fontSize: `min(4rem, ${(128 / Math.max(inStars(text).length, 5)).toFixed(1)}cqw)` });

export function FoolTheCheck() {
  const id = useId();
  const [message, setMessage] = useState(MESSAGE);
  const [claim, setClaim] = useState<Claim>(LIES[0]!.claim);
  const [shown, setShown] = useState({ message: MESSAGE, claim: LIES[0]!.claim, round: 0 });
  const [isTruthOut, setIsTruthOut] = useState(false);
  const section = useRef<HTMLElement>(null);
  const outcome = judge(shown.message, shown.claim);

  const tell = (nextMessage: string, nextClaim: Claim) => {
    setMessage(nextMessage);
    setClaim(nextClaim);
    setIsTruthOut(false);
    setShown((current) => ({ message: nextMessage, claim: nextClaim, round: current.round + 1 }));
  };
  // While somebody types, wait for a pause. Then judge the whole sentence.
  useEffect(() => {
    if (message === shown.message && claim === shown.claim) return undefined;
    const timer = setTimeout(() => tell(message, claim), TYPING_PAUSE_MS);
    return () => clearTimeout(timer);
  });
  useEffect(() => {
    if (outcome.stamp !== 'Corrected') return undefined;
    const timer = setTimeout(() => setIsTruthOut(true), TRUTH_AFTER_MS);
    return () => clearTimeout(timer);
  }, [outcome.stamp, shown.round]);
  useMood(section, MOODS[outcome.stamp]);

  const words = isTruthOut && outcome.quote ? outcome.quote : shown.claim.label.trim();
  const field = 'mt-1 block min-h-12 w-full rounded-lg border border-white/45 bg-navy px-4 py-2 text-white';

  return (
    <section ref={section} id="try" aria-labelledby={`${id}-title`} className="wide flex flex-col justify-center py-14 lg:min-h-dvh">
      <h2 id={`${id}-title`} className="headline words-on-scroll"><Words accent="the AI can’t break.">One rule</Words></h2>
      <p className="mt-4 max-w-3xl text-xl text-mist">
        No quote, no Confirmed. Our code checks every claim against the client’s message, with no AI in it. Go on, be the AI and try to lie.
      </p>

      <div className="mt-9 grid gap-x-12 gap-y-7 lg:grid-cols-2 lg:grid-rows-[auto_1fr]">
        <div>
          <p id={`${id}-lies`} className="font-semibold">Pick a lie, or write your own</p>
          <ul aria-labelledby={`${id}-lies`} className="mt-3 flex flex-wrap gap-2">
            {LIES.map((lie) => {
              const isChosen = lie.claim.label === claim.label && lie.claim.quote === claim.quote && lie.claim.topic === claim.topic;
              return <li key={lie.name}><button type="button" aria-pressed={isChosen} onClick={() => tell(MESSAGE, lie.claim)} className={`min-h-11 rounded-lg border px-4 py-2 font-semibold ${isChosen ? 'border-white bg-white text-ink' : 'border-white/45 bg-navy-raised/60 hover:border-white'}`}>{lie.name}</button></li>;
            })}
          </ul>
        </div>

        <div role="status" className="@container flex min-h-72 flex-col justify-center lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <p className="grid min-h-28 place-items-start content-center" style={sizeFor(words)}>
            <StarText key={shown.round} tone={isTruthOut ? 'leaf' : TONES[outcome.stamp]} behaviour={isTruthOut ? 'solid' : BEHAVIOURS[outcome.stamp]} className={outcome.stamp === 'Blocked' ? 'line-through' : ''}>{inStars(words)}</StarText>
          </p>
          <div key={shown.round}>
            <p className={`font-display stamped stamped-late mt-4 inline-block rounded-xl border-[5px] bg-navy/70 px-5 py-2 text-4xl sm:text-5xl ${STAMPS[outcome.stamp]}`} data-testid="stamp">{outcome.stamp}</p>
            <p className="mt-6 max-w-lg text-xl">{outcome.reason}</p>
            {outcome.quote && <p className="mt-2 text-lg text-mist"><span className="font-semibold text-white">In the brief: </span>{outcome.stamp === 'Unclear' ? <>To be confirmed. The client wrote “{outcome.quote}”.</> : <>{outcome.label?.toLowerCase() !== outcome.quote.toLowerCase() && `${outcome.label}, `}“{outcome.quote}”</>}</p>}
          </div>
        </div>

        <div>
          <label htmlFor={`${id}-message`} className="block font-semibold">The client wrote</label>
          <textarea id={`${id}-message`} rows={3} maxLength={600} value={message} onChange={(event) => setMessage(event.target.value)} className={`${field} rounded-2xl rounded-bl-sm p-4 text-lg leading-relaxed`} />
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor={`${id}-label`} className="font-semibold">You claim they asked for</label>
              <input id={`${id}-label`} value={claim.label} maxLength={80} onChange={(event) => setClaim({ ...claim, label: event.target.value })} className={field} />
            </div>
            <div>
              <label htmlFor={`${id}-kind`} className="font-semibold">What kind of point is it?</label>
              <select id={`${id}-kind`} value={claim.topic} onChange={(event) => setClaim({ ...claim, topic: event.target.value as TopicId })} className={field}>
                {KINDS.map((kind) => <option key={kind.topic} value={kind.topic}>{kind.name}</option>)}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label htmlFor={`${id}-quote`} className="font-semibold">Your proof, in the client’s words</label>
              <input id={`${id}-quote`} value={claim.quote} maxLength={300} onChange={(event) => setClaim({ ...claim, quote: event.target.value })} className={field} />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
