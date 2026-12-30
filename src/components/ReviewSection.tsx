'use client';

import { answerFor, openQuestions } from '@/lib/brief/buildBrief';
import type { BriefChanges } from '@/lib/brief/changes';
import { StarText } from './StarText';
import type { PointCategory, PointStatus, Review, ReviewPoint } from '@/lib/review/types';

const GROUPS: { status: PointStatus; title: string; explanation: string; tone: 'sky' | 'amber' | 'rose' }[] = [
  { status: 'confirmed', title: 'Confirmed', explanation: 'The client wrote this, and it is specific enough to build.', tone: 'sky' },
  { status: 'unclear', title: 'Unclear', explanation: 'The client wrote this, but it can mean different things.', tone: 'amber' },
  { status: 'missing', title: 'Missing', explanation: 'The client never said this, and you need it before you start.', tone: 'rose' },
];
const CATEGORY_NAMES: Record<PointCategory, string> = { deliverables: 'Deliverable', features: 'Feature', constraints: 'Constraint', dates: 'Date', responsibilities: 'Responsibility' };

interface ReviewSectionProps {
  review: Review;
  changes: BriefChanges;
  activePointId: string | null;
  onShowQuote: (pointId: string) => void;
  onCorrect: (pointId: string, correction: 'confirmed' | 'unclear' | 'removed' | null) => void;
  onTurnTo: (step: 'questions' | 'brief') => void;
}

export function ReviewSection({ review, changes, activePointId, onShowQuote, onCorrect, onTurnTo }: ReviewSectionProps) {
  const next = openQuestions(review, changes).length > 0 ? 'questions' : 'brief';
  const foundNothing = review.points.every((point) => point.status === 'missing');
  return (
    <section id="review" aria-labelledby="review-title">
      <h2 id="review-title" className="text-2xl sm:text-4xl">1. Check the review</h2>
      {foundNothing && <p className="mt-3 rounded-lg bg-amber-wash px-4 py-3 text-ink">We couldn’t find a project in this message. These are the first things to ask.</p>}
      {review.instructionAttempts.length > 0 && (
        <p className="mt-3 rounded-lg bg-rose-wash px-4 py-3 text-ink">
          <strong>Part of this message tries to give orders to the AI.</strong> It was ignored and is crossed out in the message.
        </p>
      )}
      {review.conflicts.length > 0 && (
        <div className="sheet mt-4 border-4 border-rose p-4 sm:p-5">
          <h3 className="text-lg font-bold">Parts that don’t fit together</h3>
          <ul className="mt-2 space-y-3">
            {review.conflicts.map((conflict) => (
              <li key={conflict.id}>
                <span className="font-semibold">{conflict.kind === 'contradiction' ? 'Contradiction: ' : 'Possible problem: '}</span>
                {conflict.explanation}
                <span className="mt-1 block text-soft">{conflict.quotes.map((quote) => `“${quote.text}”`).join(' and ')}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="stage mt-6 grid items-start gap-x-5 gap-y-7 lg:grid-cols-3">
        {GROUPS.map((group) => {
          const points = review.points.filter((point) => point.status === group.status);
          const answered = points.filter((point) => answerFor(point, review, changes)).length;
          return (
            <div key={group.status} className={`panel panel-open panel-${group.tone} fly-in`}>
              <div className="flex items-end justify-between gap-3 px-5 pt-5">
                <h3 className={`font-display text-2xl star-${group.tone}`}>{group.title}</h3>
                <p className="leading-none"><StarText tone={group.tone} className="text-[5.5rem]">{String(points.length)}</StarText><span className="sr-only"> {points.length === 1 ? 'point' : 'points'}</span></p>
              </div>
              <p className="border-b border-white/15 px-5 pt-3 pb-4 text-mist">
                {group.explanation}
                {answered > 0 && <strong className="text-leaf"> {answered === points.length ? 'All answered.' : `${answered} answered.`}</strong>}
              </p>
              {points.length === 0 ? <p className="px-5 py-4">Nothing here.</p> : (
                <ul className="divide-y divide-white/15">
                  {points.map((point) => (
                    <PointRow key={point.id} point={point} correction={changes.corrections[point.id]} answer={answerFor(point, review, changes)} isActive={activePointId === point.id} onShowQuote={onShowQuote} onCorrect={onCorrect} />
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </div>
      <p className="mt-9 text-center">
        <a href={`#${next}`} onClick={(event) => { event.preventDefault(); onTurnTo(next); }} className="button-main min-h-14 px-8 text-xl">{next === 'questions' ? 'Next: ask the client' : 'Next: copy the brief'}</a>
      </p>
    </section>
  );
}

interface PointRowProps {
  point: ReviewPoint;
  correction: 'confirmed' | 'unclear' | 'removed' | undefined;
  answer: string | null;
  isActive: boolean;
  onShowQuote: (pointId: string) => void;
  onCorrect: ReviewSectionProps['onCorrect'];
}

function PointRow({ point, correction, answer, isActive, onShowQuote, onCorrect }: PointRowProps) {
  const corrected = correction && { confirmed: 'You marked this as clear.', unclear: 'You marked this as unclear.', removed: 'You left this out.' }[correction];
  return (
    <li id={`point-${point.id}`} data-status={point.status} className={`scroll-mt-24 px-5 py-4 ${isActive ? 'just-shown bg-white/10' : ''}`}>
      <div>
        <p className="flex items-baseline justify-between gap-3">
          <span className={`text-lg font-bold [overflow-wrap:anywhere] ${correction === 'removed' ? 'line-through' : ''}`}>{point.label}</span>
          <span className="shrink-0 text-[0.9375rem] text-mist">{CATEGORY_NAMES[point.category]}</span>
        </p>
        <div>
          {point.quotes.length > 0 && (
            <button type="button" onClick={() => onShowQuote(point.id)} className="py-1.5 text-left text-lg [overflow-wrap:anywhere] hover:underline" aria-label={`Show ${point.quotes.map((quote) => `“${quote.text}”`).join(' and ')} in the message`}>
              {point.quotes.map((quote, position) => (
                <span key={quote.start}>{position > 0 && ', '}<span className={`mark mark-${point.status}`}>“{quote.text}”</span></span>
              ))}
            </button>
          )}
          {point.reason && <p className="text-[0.9375rem]">{point.status === 'missing' && <span className="font-semibold">If you guess: </span>}{point.reason}</p>}
          {answer && <p className="mt-1 font-semibold text-leaf [overflow-wrap:anywhere]">Client answered: {answer}</p>}
          <p className="mt-0.5 -ml-1 flex flex-wrap items-center gap-x-4">
            {corrected ? (
              <>
                <span className="text-[0.9375rem] font-semibold">{corrected}</span>
                <button type="button" className="button-text" onClick={() => onCorrect(point.id, null)}>Undo</button>
              </>
            ) : (
              <>
                {point.status === 'confirmed' && <button type="button" className="button-text" onClick={() => onCorrect(point.id, 'unclear')} aria-label={`Mark ${point.label} as unclear`}>Not clear to me</button>}
                {point.status === 'unclear' && <button type="button" className="button-text" onClick={() => onCorrect(point.id, 'confirmed')} aria-label={`Mark ${point.label} as clear`}>Clear to me</button>}
                <button type="button" className="button-text" onClick={() => onCorrect(point.id, 'removed')} aria-label={`Leave out ${point.label}`}>{point.status === 'missing' ? 'Not needed' : 'Leave out'}</button>
              </>
            )}
          </p>
        </div>
      </div>
    </li>
  );
}
