'use client';

import { useId, useState } from 'react';
import { findInstructionAttempts } from '@/lib/review/instructionGuard';
import { checkAll } from '@/lib/review/reviewRequest';
import { topicText } from '@/lib/review/topics';
import type { TopicId } from '@/lib/review/types';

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

const LOOKS = {
  Blocked: { box: 'bg-rose-wash', stamp: 'border-rose-deep text-rose-deep' },
  Unclear: { box: 'bg-amber-wash', stamp: 'border-amber-deep text-amber-deep' },
  Corrected: { box: 'bg-leaf-wash', stamp: 'border-leaf-deep text-leaf-deep' },
  Confirmed: { box: 'bg-sky-wash', stamp: 'border-sky-deep text-sky-deep' },
};

export function FoolTheCheck() {
  const id = useId();
  const [message, setMessage] = useState(MESSAGE);
  const [claim, setClaim] = useState<Claim>(LIES[0]!.claim);
  const outcome = judge(message, claim);
  const field = 'mt-1 block min-h-11 w-full rounded-lg border border-[#8f9cc4] bg-white px-3 py-2';

  return (
    <section id="try" aria-labelledby={`${id}-title`} className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20">
      <h2 id={`${id}-title`} className="text-3xl sm:text-4xl">Be the AI. Try to lie.</h2>
      <p className="mt-4 max-w-2xl text-lg">
        AI can make things up. So our code checks every claim against the client’s message before you see it. This is that same code, with no AI in it. Try to get something false past it.
      </p>

      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-10">
        <div>
          <label htmlFor={`${id}-message`} className="font-semibold">The client wrote</label>
          <textarea id={`${id}-message`} rows={4} maxLength={600} value={message} onChange={(event) => setMessage(event.target.value)} className="mt-1 block w-full rounded-2xl rounded-bl-sm bg-navy p-5 text-lg leading-relaxed text-white" />
          <p id={`${id}-lies`} className="mt-6 font-semibold">Pick a lie, or write your own</p>
          <ul aria-labelledby={`${id}-lies`} className="mt-2 flex flex-wrap gap-2">
            {LIES.map((lie) => {
              const isChosen = lie.claim.label === claim.label && lie.claim.quote === claim.quote && lie.claim.topic === claim.topic;
              return <li key={lie.name}><button type="button" aria-pressed={isChosen} onClick={() => { setMessage(MESSAGE); setClaim(lie.claim); }} className={`button-plain ${isChosen ? 'button-chosen' : ''}`}>{lie.name}</button></li>;
            })}
          </ul>
        </div>

        <div className="overflow-hidden rounded-2xl border border-line bg-white">
          <div className="grid gap-4 p-5 sm:grid-cols-2 sm:p-6">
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
          <div role="status" className={`min-h-52 p-5 sm:p-6 ${LOOKS[outcome.stamp].box}`}>
            <p key={`${outcome.stamp}${claim.label}${claim.quote}`} className={`font-display stamped inline-block rounded-lg border-4 px-4 py-1.5 text-3xl sm:text-4xl ${LOOKS[outcome.stamp].stamp}`} data-testid="stamp">{outcome.stamp}</p>
            <p className="mt-4 text-lg">{outcome.reason}</p>
            {outcome.quote && <p className="mt-2"><span className="font-semibold">In the brief: </span>{outcome.stamp === 'Unclear' ? <>To be confirmed. The client wrote “{outcome.quote}”.</> : <>{outcome.label?.toLowerCase() !== outcome.quote.toLowerCase() && `${outcome.label}, `}“{outcome.quote}”</>}</p>}
          </div>
        </div>
      </div>
    </section>
  );
}
