'use client';

import { useState } from 'react';
import { possibleProjects } from '@/lib/brief/buildBrief';
import { NO_CHANGES } from '@/lib/brief/changes';
import { reviewRequest } from '@/lib/review/reviewRequest';
import { SAMPLE_REQUESTS } from './samples';

/** Runs on the real engine, in the browser, with the built-in rules. */
const review = reviewRequest(SAMPLE_REQUESTS[0]!.message, null);
const QUESTIONS = review.questions.slice(0, 4);

export function HeroDemo() {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const { count } = possibleProjects(review, { ...NO_CHANGES, answers });
  const next = QUESTIONS.find((question) => !answers[question.id]);

  return (
    <section aria-label="Example you can try" className="flex h-full flex-col rounded-3xl rounded-br-md bg-navy-raised p-5 sm:p-8">
      <p className="text-xl leading-relaxed sm:text-2xl sm:leading-relaxed">
        I need a <span className="mark mark-unclear">modern</span> <span className="mark mark-confirmed">website for my bakery</span>.{' '}
        <span className="mark mark-confirmed">5 pages</span>. Need it <span className="mark mark-unclear">quickly</span>.
      </p>
      <div className="mt-6 lg:my-auto lg:py-6">
        <span key={count} className="font-display just-counted text-8xl leading-none text-amber tabular-nums lg:text-[9.5rem]" data-testid="hero-count">{count}</span>
        <p className="mt-3 text-xl leading-snug" role="status">{count === 1 ? 'project left. Now you can give a price.' : 'different projects fit these words'}</p>
      </div>

      <div className="mt-6 min-h-48 border-t border-navy-line pt-5">
        {next ? (
          <>
            <p className="text-[0.9375rem] text-[#c3ccec]">Answer as the client, {QUESTIONS.indexOf(next) + 1} of {QUESTIONS.length}</p>
            <p className="mt-1 text-xl font-bold">{next.question}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {next.choices.map((choice) => (
                <button key={choice} type="button" onClick={() => setAnswers((current) => ({ ...current, [next.id]: choice }))} className="min-h-11 rounded-lg bg-white px-4 py-2 font-semibold text-ink hover:bg-amber">{choice}</button>
              ))}
            </div>
          </>
        ) : (
          <>
            <ul className="space-y-1.5">
              {QUESTIONS.map((question) => (
                <li key={question.id}><span className="text-[#c3ccec]">{review.points.find((point) => point.id === question.pointId)?.label}: </span><strong>{answers[question.id]}</strong></li>
              ))}
            </ul>
            <button type="button" onClick={() => setAnswers({})} className="mt-3 min-h-11 font-semibold underline underline-offset-4">Start again</button>
          </>
        )}
      </div>
    </section>
  );
}
