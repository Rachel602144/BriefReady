'use client';

import Link from 'next/link';
import { possibleProjects, verdict } from '@/lib/brief/buildBrief';
import type { BriefChanges } from '@/lib/brief/changes';
import type { Review, ReviewEngine } from '@/lib/review/types';
import { MessageWithMarks } from './MessageWithMarks';

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

interface MessageBandProps {
  review: Review;
  changes: BriefChanges;
  activePointId: string | null;
  isReading: boolean;
  onSelectPoint: (pointId: string) => void;
  onRetryWithAi: () => void;
  onStartOver: () => void;
}

/** The top of a review: what the client wrote, whether it can be priced yet, and how many projects still fit. */
export function MessageBand({ review, changes, activePointId, isReading, onSelectPoint, onRetryWithAi, onStartOver }: MessageBandProps) {
  const state = verdict(review, changes);
  const { count, questions } = possibleProjects(review, changes);
  const texts = {
    wait: { title: 'Don’t give a price yet', detail: `${plural(state.critical, 'critical answer is', 'critical answers are')} still missing.`, edge: 'border-rose' },
    almost: { title: 'Nearly ready to price', detail: `Nothing critical is open. ${plural(state.important, 'important answer', 'important answers')} would make it safer.`, edge: 'border-amber' },
    ready: { title: 'Ready to price', detail: 'Every critical and important question has an answer.', edge: 'border-[#6fdc9c]' },
  }[state.verdict];

  return (
    <section aria-labelledby="verdict" className={`on-navy border-b-8 bg-navy text-white ${texts.edge}`}>
      <div className="mx-auto grid max-w-7xl gap-x-12 gap-y-6 px-4 pt-6 pb-8 sm:px-6 sm:pt-8 lg:grid-cols-[minmax(0,1fr)_17rem]">
        <div>
          <div role="status">
            <h1 id="verdict" tabIndex={-1} className="text-[1.75rem] outline-none sm:text-4xl">{texts.title}</h1>
            <p className="mt-2 text-lg text-[#d5dcf5]">{texts.detail}</p>
          </div>
          <div className="mt-5 rounded-3xl rounded-bl-md bg-navy-raised">
            <div className="max-h-72 overflow-y-auto px-5 pt-5 pb-4 sm:px-7 sm:pt-6" tabIndex={0} role="region" aria-label="The client’s message with marks">
              <MessageWithMarks review={review} activePointId={activePointId} onSelectPoint={onSelectPoint} />
            </div>
            <ul className="flex flex-wrap gap-x-4 gap-y-2 px-5 pb-4 text-[0.9375rem] sm:px-7">
              <li><span className="mark mark-confirmed">Confirmed</span></li>
              <li><span className="mark mark-unclear">Unclear</span></li>
              {review.instructionAttempts.length > 0 && <li><span className="mark mark-order">Ignored</span></li>}
            </ul>
          </div>
        </div>

        <div className="flex flex-wrap items-end gap-x-5 gap-y-2 lg:flex-col lg:items-start lg:justify-end">
          <p className="leading-none"><span key={count} className="font-display just-counted text-7xl text-amber tabular-nums lg:text-[7rem]">{count}</span></p>
          <p className="max-w-64 text-lg leading-snug">
            {count === 1
              ? 'project is left, now that the biggest questions are answered.'
              : `different projects still fit. ${questions === 1 ? 'One big question is' : `The ${questions} biggest questions are`} open, with 3 likely answers each.`}
          </p>
        </div>

        <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-3 text-[0.9375rem] text-[#d5dcf5] lg:col-span-2">
          <div className="max-w-2xl">
            <ReadBy engine={review.engine} isReading={isReading} onRetryWithAi={onRetryWithAi} />
            {review.blocked.length > 0 && (
              <details className="mt-1">
                <summary className="py-1 font-semibold text-white">See what was blocked</summary>
                <ul className="mt-2 space-y-3">
                  {review.blocked.map((blocked, position) => (
                    <li key={position}>
                      <span className="font-semibold text-white">{blocked.label}</span>
                      {blocked.claimedQuote && <> with the quote “{blocked.claimedQuote}”</>}
                      <span className="block">{blocked.reason}</span>
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </div>
          <p className="flex flex-wrap gap-x-6 gap-y-1 font-semibold text-white">
            <Link href="/how-it-works#try" className="py-1 underline underline-offset-4">Try to fool the check</Link>
            <button type="button" onClick={onStartOver} className="py-1 underline underline-offset-4">Review another message</button>
          </p>
        </div>
      </div>
    </section>
  );
}

function ReadBy({ engine, isReading, onRetryWithAi }: { engine: ReviewEngine; isReading: boolean; onRetryWithAi: () => void }) {
  if (engine.mode === 'ai') {
    return (
      <p>
        <strong className="text-white">{engine.model}</strong>{' '}
        {engine.suggested === 0
          ? 'found nothing to list, so our built-in rules picked out the plain facts.'
          : `suggested ${plural(engine.suggested, 'point', 'points')}. Our code checked every quote. ${engine.blocked === 0 ? 'None had to be blocked.' : `${engine.blocked} ${engine.blocked === 1 ? 'was' : 'were'} blocked.`}`}
      </p>
    );
  }
  return (
    <p>
      {engine.fallbackReason && <>{engine.fallbackReason} </>}
      BriefReady read this with its <strong className="text-white">built-in rules</strong>. They find plain facts and vague words, but can miss unusual wording.
      {engine.fallbackReason && engine.fallbackReason !== 'The AI is not connected on this site.' && (
        <button type="button" onClick={onRetryWithAi} disabled={isReading} className="ml-1 font-semibold text-white underline underline-offset-4">{isReading ? 'Reading again' : 'Try the AI again'}</button>
      )}
    </p>
  );
}
