'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { possibleProjects, verdict } from '@/lib/brief/buildBrief';
import type { BriefChanges } from '@/lib/brief/changes';
import type { Review, ReviewEngine } from '@/lib/review/types';
import { MessageWithMarks } from './MessageWithMarks';
import { sky } from '@/lib/sky/engine';
import { useSheets } from '@/lib/sky/useSheets';
import { setMood } from './SkyBackground';
import { StarText } from './StarText';
import { Words } from './Words';

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

interface MessageBandProps {
  review: Review;
  changes: BriefChanges;
  activePointId: string | null;
  isReading: boolean;
  onSelectPoint: (pointId: string) => void;
  onRetryWithAi: () => void;
  onStartOver: () => void;
  onTurnTo: (step: 'questions' | 'brief') => void;
}

/** The top of a review: what the client wrote, whether it can be priced yet, and how many projects still fit. */
export function MessageBand({ review, changes, activePointId, isReading, onSelectPoint, onRetryWithAi, onStartOver, onTurnTo }: MessageBandProps) {
  const state = verdict(review, changes);
  const { count, questions } = possibleProjects(review, changes);
  useSheets(count);
  const texts = {
    wait: { title: ['Don’t give', 'a price yet'], detail: `${plural(state.critical, 'critical answer is', 'critical answers are')} still missing.`, next: 'See what is missing' },
    almost: { title: ['Nearly ready', 'to price'], detail: `Nothing critical is open. ${plural(state.important, 'important answer', 'important answers')} would make it safer.`, next: 'See what is still open' },
    ready: { title: ['Ready', 'to price'], detail: 'Every critical and important question has an answer.', next: 'Go to the brief' },
  }[state.verdict];

  useEffect(() => {
    sky.rush(1);
    setMood(state.verdict === 'wait' ? 'danger' : state.verdict === 'almost' ? 'warn' : 'safe');
    return () => setMood('calm');
  }, [state.verdict]);

  return (
    <section aria-labelledby="verdict">
      <div className="wide grid content-center items-center gap-x-12 gap-y-6 pt-6 pb-52 sm:pt-10 lg:content-start lg:pb-10 lg:pt-[5dvh] lg:min-h-[calc(100dvh-8.5rem)] lg:grid-cols-[minmax(0,1fr)_22rem] xl:grid-cols-[minmax(0,1fr)_28rem]">
        <div>
          <div className="relative">
            <div role="status">
              <h1 id="verdict" tabIndex={-1} key={state.verdict} className="headline outline-none"><Words accent={texts.title[1]} tone={state.verdict === 'ready' ? 'leaf' : 'amber'}>{texts.title[0]!}</Words></h1>
              <p className="mt-3 text-xl text-mist sm:flex sm:min-h-12 sm:items-center sm:pr-68">{texts.detail}</p>
            </div>
            {/* Beside the small text, so the verdict keeps its full width. */}
            <a href={state.verdict === 'ready' ? '#brief' : '#review'} onClick={(event) => { if (state.verdict === 'ready') { event.preventDefault(); onTurnTo('brief'); } }} className="button-main min-h-12 px-6 text-lg max-sm:mt-5 sm:absolute sm:right-0 sm:bottom-0">{texts.next}</a>
          </div>
          <div className="relative mt-7 overflow-hidden rounded-3xl rounded-bl-md panel">
            {isReading && <span aria-hidden="true" className="scan" />}
            <div className="max-h-96 overflow-y-auto px-5 pt-5 pb-4 sm:px-7 sm:pt-6" tabIndex={0} role="region" aria-label="The client’s message with marks">
              <MessageWithMarks review={review} activePointId={activePointId} onSelectPoint={onSelectPoint} />
            </div>
            <ul className="flex flex-wrap gap-x-4 gap-y-2 px-5 pb-4 text-[0.9375rem] sm:px-7">
              <li><span className="mark mark-confirmed">Confirmed</span></li>
              <li><span className="mark mark-unclear">Unclear</span></li>
              {review.instructionAttempts.length > 0 && <li><span className="mark mark-order">Ignored</span></li>}
            </ul>
            <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-2 border-t border-white/15 px-5 py-3 text-[0.9375rem] text-mist sm:px-7">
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
        </div>

        {/* On small screens the bar at the bottom shows the count, and the sheets get the space below the message. */}
        <div className="max-lg:hidden lg:self-start">
          <p className="leading-none"><StarText tone={state.verdict === 'ready' ? 'leaf' : 'amber'} className="text-[min(13rem,31dvh)] xl:text-[min(17rem,31dvh)]">{String(count)}</StarText></p>
          <p className="on-sea mt-2 max-w-104 text-lg leading-snug [text-shadow:0_1px_12px_#000]">
            {count === 1
              ? 'project left. The big questions are answered.'
              : `different projects still fit. ${plural(questions, 'big question is', 'big questions are')} open.`}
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
