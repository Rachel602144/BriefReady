'use client';

import type { Review } from '@/lib/review/types';
import { MessageWithMarks } from './MessageWithMarks';

interface MessagePanelProps {
  review: Review;
  activePointId: string | null;
  isReading: boolean;
  onSelectPoint: (pointId: string) => void;
  onRetryWithAi: () => void;
}

export function MessagePanel({ review, activePointId, isReading, onSelectPoint, onRetryWithAi }: MessagePanelProps) {
  const { engine } = review;
  return (
    <div className="on-navy flex max-h-full flex-col overflow-hidden rounded-2xl rounded-bl-sm bg-navy text-white">
      <div className="px-5 pt-5 sm:px-6">
        <h2 className="text-lg">The client’s message</h2>
        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-[0.9375rem]">
          <li><span className="mark mark-confirmed">Confirmed</span></li>
          <li><span className="mark mark-unclear">Unclear</span></li>
          {review.instructionAttempts.length > 0 && <li><span className="mark mark-order">Ignored</span></li>}
        </ul>
      </div>
      <div className="min-h-24 flex-1 overflow-y-auto px-5 py-4 sm:px-6" tabIndex={0} role="region" aria-label="The client’s message with marks">
        <MessageWithMarks review={review} activePointId={activePointId} onSelectPoint={onSelectPoint} />
      </div>
      <div className="border-t border-navy-line px-5 py-4 text-[0.9375rem] text-[#d5dcf5] sm:px-6">
        {engine.mode === 'ai' ? (
          <p>
            <strong className="text-white">{engine.model}</strong>{' '}
            {engine.suggested === 0
              ? 'found nothing to list, so our built-in rules picked out the plain facts.'
              : `suggested ${engine.suggested} ${engine.suggested === 1 ? 'point' : 'points'}. Our code looked for every quote in the message. ${engine.blocked === 0 ? 'None had to be blocked.' : `${engine.blocked} ${engine.blocked === 1 ? 'was' : 'were'} blocked.`}`}
          </p>
        ) : (
          <p>
            {engine.fallbackReason && <>{engine.fallbackReason} </>}
            BriefReady read this with its <strong className="text-white">built-in rules</strong>. They find plain facts and vague words, but can miss unusual wording.
            {engine.fallbackReason && engine.fallbackReason !== 'The AI is not connected on this site.' && (
              <button type="button" onClick={onRetryWithAi} disabled={isReading} className="ml-1 font-semibold text-white underline underline-offset-4">{isReading ? 'Reading again' : 'Try the AI again'}</button>
            )}
          </p>
        )}
        {review.blocked.length > 0 && (
          <details className="mt-2">
            <summary className="py-1 font-semibold text-white">See what was blocked</summary>
            <ul className="mt-2 max-h-48 space-y-3 overflow-y-auto pr-2">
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
    </div>
  );
}
