'use client';

import { useEffect, useState } from 'react';
import { openQuestions, verdict } from '@/lib/brief/buildBrief';
import type { BriefChanges } from '@/lib/brief/changes';
import type { PointStatus, Review } from '@/lib/review/types';

type StepId = 'review' | 'questions' | 'brief';
const topOf = (id: StepId) => document.getElementById(id)?.getBoundingClientRect().top ?? Infinity;

interface StepBarProps {
  review: Review;
  changes: BriefChanges;
  isBriefPage: boolean;
  onTurnTo: (step: 'questions' | 'brief') => void;
}

/** The way from the message to the finished brief. It is always in view, and says where you are and what is still open. */
export function StepBar({ review, changes, isBriefPage, onTurnTo }: StepBarProps) {
  const [current, setCurrent] = useState<StepId>('review');
  const open = openQuestions(review, changes).length;
  const { critical, important } = verdict(review, changes);
  const countOf = (status: PointStatus) => review.points.filter((point) => point.status === status).length;
  const steps: { id: StepId; name: string; short: string; detail: string }[] = [
    { id: 'review', name: 'Check the review', short: 'Check', detail: `${countOf('confirmed')} confirmed, ${countOf('unclear')} unclear, ${countOf('missing')} missing` },
    { id: 'questions', name: 'Ask the client', short: 'Ask', detail: open === 0 ? 'Every question is answered' : open === 1 ? '1 question is open' : `${open} questions are open` },
    { id: 'brief', name: 'Copy the brief', short: 'Brief', detail: critical > 0 ? `${critical} critical still open` : important > 0 ? `${important} important still open` : 'Ready to price' },
  ];

  useEffect(() => {
    const follow = () => {
      const middle = innerHeight * 0.45;
      const isBeside = Math.abs(topOf('brief') - topOf('questions')) < 80;
      if (topOf(isBriefPage ? 'brief' : 'questions') > middle) setCurrent('review');
      else setCurrent(isBriefPage || (!isBeside && topOf('brief') < middle) ? 'brief' : 'questions');
    };
    follow();
    addEventListener('scroll', follow, { passive: true });
    addEventListener('resize', follow);
    return () => {
      removeEventListener('scroll', follow);
      removeEventListener('resize', follow);
    };
  }, [isBriefPage]);

  return (
    <nav aria-label="Steps" className="step-bar sticky top-0 z-20 border-y border-white/15 bg-[rgb(8_11_30/0.985)]">
      <ol className="wide grid grid-cols-3 gap-x-3 sm:gap-x-8">
        {steps.map((step, index) => (
          <li key={step.id} className="min-w-0">
            <a href={`#${step.id}`} onClick={(event) => { if (step.id !== 'review') { event.preventDefault(); onTurnTo(step.id); } }} aria-current={current === step.id ? 'step' : undefined} className={`flex min-h-12 items-center gap-2.5 border-b-[3px] py-2 lg:gap-3.5 ${current === step.id ? 'border-amber' : 'border-transparent hover:border-white/50'}`}>
              <span aria-hidden="true" className={`font-display grid size-7 shrink-0 place-items-center rounded-full text-sm lg:size-8 ${current === step.id ? 'bg-amber text-navy' : 'border border-white/60'}`}>{index + 1}</span>
              <span className="min-w-0 leading-tight">
                <span className="block truncate font-bold lg:text-lg"><span className="sm:hidden">{step.short}</span><span className="max-sm:hidden">{step.name}</span></span>
                <span className="block truncate text-[0.9375rem] text-mist max-lg:hidden">{step.detail}</span>
              </span>
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}
