'use client';

import { useEffect, useRef, useState } from 'react';
import { possibleProjects } from '@/lib/brief/buildBrief';
import { NO_CHANGES } from '@/lib/brief/changes';
import { reviewRequest } from '@/lib/review/reviewRequest';
import { sky } from '@/lib/sky/engine';
import { useMood } from '@/lib/sky/useMood';
import { SAMPLE_REQUESTS } from './samples';
import { StarText } from './StarText';

/** Runs on the real engine, in the browser, with the built-in rules. */
const review = reviewRequest(SAMPLE_REQUESTS[0]!.message, null);
const QUESTIONS = review.questions.slice(0, 4);
const PRICES = ['₹10,000', '₹25,000', '₹60,000'];
const BREAK_MS = 260;

/** Lets people make the mistake first: pricing a message that could mean 81 different jobs. */
export function HeroGame() {
  const [price, setPrice] = useState<string | null>(null);
  const [isBreaking, setIsBreaking] = useState(false);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const section = useRef<HTMLElement>(null);
  const bubble = useRef<HTMLDivElement>(null);
  const question = useRef<HTMLParagraphElement>(null);
  const headline = useRef<HTMLHeadingElement>(null);
  const { count } = possibleProjects(review, { ...NO_CHANGES, answers });
  const next = QUESTIONS.find((question) => !answers[question.id]);

  useMood(section, !price ? 'calm' : count > 9 ? 'danger' : count > 1 ? 'warn' : 'safe');

  // The pressed button disappears with its question, so the focus moves on to the next one.
  useEffect(() => { if (Object.keys(answers).length > 0) (question.current ?? headline.current)?.focus({ preventScroll: true }); }, [answers]);

  const guess = (amount: string) => {
    if (isBreaking) return;
    setIsBreaking(true);
    if (bubble.current) sky.burst(bubble.current.getBoundingClientRect(), 'rose', 0.4);
    setTimeout(() => {
      setPrice(amount);
      setIsBreaking(false);
      headline.current?.focus({ preventScroll: true });
    }, BREAK_MS);
  };

  return (
    <section ref={section} aria-label="Example you can try" className="mx-auto grid max-w-7xl items-center gap-x-10 gap-y-8 px-4 pt-4 pb-14 sm:px-6 lg:min-h-[calc(100dvh-4.5rem)] lg:grid-cols-[minmax(0,1fr)_minmax(0,29rem)] lg:pb-20">
      <div>
        <h1 ref={headline} tabIndex={-1} key={price === null ? 'ask' : next ? 'which' : 'done'} className="focus-in text-[2rem] outline-none sm:text-5xl xl:text-[3.75rem]">
          {price === null ? 'A client sends you this. What would you charge?' : next ? `${price}. For which project?` : 'Now you know what you are pricing.'}
        </h1>

        {price === null ? (
          <>
            {/* Plain on purpose. This is what the start of every bad project looks like. */}
            <div ref={bubble} className={`mt-8 max-w-2xl rounded-2xl rounded-bl-sm bg-[#e4e6eb] px-5 py-4 font-[Arial,sans-serif] text-xl text-[#1c1e21] ${isBreaking ? 'breaking' : ''}`}>
              {SAMPLE_REQUESTS[0]!.message}
            </div>
            <div className="mt-7 flex flex-wrap gap-3">
              {PRICES.map((amount) => <button key={amount} type="button" onClick={() => guess(amount)} className="button-main min-h-14 px-7 text-xl">{amount}</button>)}
            </div>
          </>
        ) : (
          <>
            <p className="mt-6 text-xl leading-relaxed sm:text-2xl sm:leading-relaxed">
              I need a <span className="mark mark-unclear mark-drawn">modern</span> <span className="mark mark-confirmed mark-drawn">website for my bakery</span>.{' '}
              <span className="mark mark-confirmed mark-drawn">5 pages</span>. Need it <span className="mark mark-unclear mark-drawn">quickly</span>.
            </p>
            {next ? (
              <div className="mt-7 max-w-xl">
                <p className="text-mist">You are the client now. Question {QUESTIONS.indexOf(next) + 1} of {QUESTIONS.length}</p>
                <p ref={question} tabIndex={-1} className="mt-1 text-2xl font-bold outline-none">{next.question}</p>
                <div key={next.id} className="mt-4 space-y-2.5">
                  {next.choices.map((choice) => <button key={choice} type="button" onClick={() => setAnswers((current) => ({ ...current, [next.id]: choice }))} className="choice">{choice}</button>)}
                </div>
              </div>
            ) : (
              <ul className="mt-7 space-y-2 text-xl">
                {QUESTIONS.map((question) => (
                  <li key={question.id}><span className="text-mist">{review.points.find((point) => point.id === question.pointId)?.label}: </span><strong>{answers[question.id]}</strong></li>
                ))}
              </ul>
            )}
          </>
        )}
        <p className="mt-7 flex flex-wrap items-center gap-x-7 gap-y-3 text-lg">
          <a href="#paste" className={price !== null && !next ? 'button-main px-6' : 'link-light'}>{price !== null && !next ? 'Try it on your own message' : 'Or paste your own message'}</a>
          {price !== null && <button type="button" className="link-light" onClick={() => { setPrice(null); setAnswers({}); }}>Start again</button>}
        </p>
      </div>

      <div className="max-lg:-order-1 max-lg:hidden max-lg:data-[on=true]:block" data-on={price !== null}>
        {price === null
          ? <span aria-hidden="true"><StarText tone="amber" behaviour="restless" className="text-[24rem]">?</StarText></span>
          : (
            <div role="status">
              <StarText tone={count === 1 ? 'leaf' : 'amber'} testId="hero-count" className="text-[7rem] sm:text-[11rem] lg:text-[15rem]">{String(count)}</StarText>
              <p className="mt-3 text-xl sm:text-2xl">{count === 1 ? 'project left. Now a price means something.' : count === 81 ? 'different projects fit those 13 words' : 'different projects still fit'}</p>
            </div>
          )}
      </div>
    </section>
  );
}
