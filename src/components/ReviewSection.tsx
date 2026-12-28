'use client';

import { answerFor } from '@/lib/brief/buildBrief';
import type { BriefChanges } from '@/lib/brief/changes';
import type { PointCategory, PointStatus, Review, ReviewPoint } from '@/lib/review/types';

const GROUPS: { status: PointStatus; title: string; explanation: string; pill: string }[] = [
  { status: 'confirmed', title: 'Confirmed', explanation: 'The client wrote this, and it is specific enough to build.', pill: 'bg-sky-wash text-sky-deep border-sky-deep' },
  { status: 'unclear', title: 'Unclear', explanation: 'The client wrote this, but it can mean different things.', pill: 'bg-amber-wash text-amber-deep border-amber-deep border-dotted' },
  { status: 'missing', title: 'Missing', explanation: 'The client never said this, and you need it before you start.', pill: 'bg-rose-wash text-rose-deep border-rose-deep border-dashed' },
];
const CATEGORY_NAMES: Record<PointCategory, string> = { deliverables: 'Deliverable', features: 'Feature', constraints: 'Constraint', dates: 'Date', responsibilities: 'Responsibility' };

interface ReviewSectionProps {
  review: Review;
  changes: BriefChanges;
  activePointId: string | null;
  onShowQuote: (pointId: string) => void;
  onCorrect: (pointId: string, correction: 'confirmed' | 'unclear' | 'removed' | null) => void;
}

export function ReviewSection({ review, changes, activePointId, onShowQuote, onCorrect }: ReviewSectionProps) {
  const foundNothing = review.points.every((point) => point.status === 'missing');
  return (
    <section id="review" aria-labelledby="review-title">
      <h2 id="review-title" className="text-xl sm:text-2xl">1. Check the review</h2>
      {foundNothing && <p className="mt-3 rounded-lg bg-amber-wash px-4 py-3">We couldn’t find a project in this message. These are the first things to ask.</p>}
      {review.instructionAttempts.length > 0 && (
        <p className="mt-3 rounded-lg bg-rose-wash px-4 py-3">
          <strong>Part of this message tries to give orders to the AI.</strong> It was ignored and is crossed out in the message.
        </p>
      )}
      {review.conflicts.length > 0 && (
        <div className="mt-4 rounded-xl border-2 border-rose-deep bg-white p-4 sm:p-5">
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
      <div className="mt-5 space-y-7">
        {GROUPS.map((group) => {
          const points = review.points.filter((point) => point.status === group.status);
          if (points.length === 0) return null;
          const answered = points.filter((point) => answerFor(point, review, changes)).length;
          return (
            <div key={group.status}>
              <h3 className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className={`rounded-md border-2 px-2.5 py-0.5 font-bold ${group.pill}`}>{group.title}, {points.length}</span>
                <span className="text-[0.9375rem] font-normal text-soft">{group.explanation}</span>
                {answered > 0 && <span className="text-[0.9375rem] font-semibold text-leaf-deep">{answered === points.length ? 'All answered.' : `${answered} answered.`}</span>}
              </h3>
              <ul className="mt-3 divide-y divide-line overflow-hidden rounded-xl border border-line bg-white">
                {points.map((point) => (
                  <PointRow key={point.id} point={point} correction={changes.corrections[point.id]} answer={answerFor(point, review, changes)} isActive={activePointId === point.id} onShowQuote={onShowQuote} onCorrect={onCorrect} />
                ))}
              </ul>
            </div>
          );
        })}
      </div>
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
    <li id={`point-${point.id}`} data-status={point.status} className={`scroll-mt-24 px-4 py-3.5 sm:px-5 ${isActive ? 'just-shown bg-[#f4f8ff]' : ''}`}>
      <div className="grid gap-x-6 gap-y-1 md:grid-cols-[minmax(0,13rem)_minmax(0,1fr)]">
        <div>
          <p className={`font-bold ${correction === 'removed' ? 'line-through' : ''}`}>{point.label}</p>
          <p className="text-[0.9375rem] text-soft">{CATEGORY_NAMES[point.category]}</p>
        </div>
        <div>
          {point.quotes.length > 0 && (
            <button type="button" onClick={() => onShowQuote(point.id)} className="py-0.5 text-left text-lg [overflow-wrap:anywhere] hover:underline" aria-label={`Show ${point.quotes.map((quote) => `“${quote.text}”`).join(' and ')} in the message`}>
              {point.quotes.map((quote, position) => (
                <span key={quote.start}>{position > 0 && ', '}<span className={point.status === 'confirmed' ? 'border-b-3 border-sky' : 'border-b-3 border-dotted border-amber'}>“{quote.text}”</span></span>
              ))}
            </button>
          )}
          {point.reason && <p className="text-ink">{point.status === 'missing' && <span className="font-semibold">If you guess: </span>}{point.reason}</p>}
          {answer && <p className="mt-1 font-semibold text-leaf-deep [overflow-wrap:anywhere]">Client answered: {answer}</p>}
          <p className="mt-1 flex flex-wrap items-center gap-x-4">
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
