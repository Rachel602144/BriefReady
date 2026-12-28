'use client';

import type { ReactNode } from 'react';
import type { Review } from '@/lib/review/types';

interface MarkedSpan {
  start: number;
  end: number;
  kind: 'confirmed' | 'unclear' | 'order';
  pointId: string | null;
  label: string;
}

/** Overlapping marks would nest buttons inside buttons, so the shorter, more exact mark wins. */
function marksFor(review: Review): MarkedSpan[] {
  const marks: MarkedSpan[] = [
    ...review.instructionAttempts.map((span): MarkedSpan => ({ start: span.start, end: span.end, kind: 'order', pointId: null, label: 'Tries to give the AI orders' })),
    ...review.points.filter((point) => point.status !== 'missing').flatMap((point) => point.quotes.map((quote): MarkedSpan => ({
      start: quote.start, end: quote.end, kind: point.status === 'confirmed' ? 'confirmed' : 'unclear', pointId: point.id, label: point.label,
    }))),
  ];
  const kept: MarkedSpan[] = [];
  for (const mark of marks.sort((first, second) => (first.kind === 'order' ? -1 : second.kind === 'order' ? 1 : (first.end - first.start) - (second.end - second.start)))) {
    if (!kept.some((other) => mark.start < other.end && other.start < mark.end)) kept.push(mark);
  }
  return kept.sort((first, second) => first.start - second.start);
}

interface MessageWithMarksProps {
  review: Review;
  activePointId: string | null;
  onSelectPoint: (pointId: string) => void;
}

export function MessageWithMarks({ review, activePointId, onSelectPoint }: MessageWithMarksProps) {
  const pieces: ReactNode[] = [];
  let cursor = 0;
  for (const mark of marksFor(review)) {
    pieces.push(review.request.slice(cursor, mark.start));
    const words = review.request.slice(mark.start, mark.end);
    const { pointId } = mark;
    pieces.push(pointId === null
      ? <mark key={mark.start} className="mark mark-order">{words}</mark>
      : (
        <button
          key={mark.start} type="button" data-mark={pointId} onClick={() => onSelectPoint(pointId)}
          aria-label={`${words}. ${mark.kind === 'confirmed' ? 'Confirmed' : 'Unclear'}: ${mark.label}`}
          className={`mark mark-${mark.kind} ${activePointId === pointId ? 'mark-active' : ''}`}
        >
          {words}
        </button>
      ));
    cursor = mark.end;
  }
  pieces.push(review.request.slice(cursor));
  // Short messages are shown large, because they are the whole story. Long ones need to fit.
  const size = review.request.length <= 160 ? 'text-xl sm:text-[1.75rem]' : review.request.length <= 420 ? 'text-lg sm:text-xl' : 'text-lg';
  return <p className={`${size} leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]`}>{pieces}</p>;
}
