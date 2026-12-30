'use client';

import { useEffect, useRef, useState } from 'react';
import { possibleProjects } from '@/lib/brief/buildBrief';
import { NO_CHANGES } from '@/lib/brief/changes';
import { reviewRequest } from '@/lib/review/reviewRequest';
import { breakPage, isPlain } from '@/lib/sky/breakPage';
import { sky } from '@/lib/sky/engine';
import { useMood } from '@/lib/sky/useMood';
import { useSheets } from '@/lib/sky/useSheets';
import { PlainQuotation } from './PlainQuotation';
import { SAMPLE_REQUESTS } from './samples';
import { StarText } from './StarText';
import { Words } from './Words';

/** Runs on the real engine, in the browser, with the built-in rules. */
const review = reviewRequest(SAMPLE_REQUESTS[0]!.message, null);
const QUESTIONS = review.questions.slice(0, 4);
const PRICES = ['₹10,000', '₹25,000', '₹60,000'];
const BREAK_MS = 260;
const PLAIN_FOR_SECONDS = 5;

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

  useSheets(count);
  useMood(section, !price ? 'calm' : count > 9 ? 'danger' : count > 1 ? 'warn' : 'safe');

  // The pressed button disappears with its question, so the focus moves on to the next one.
  useEffect(() => { if (Object.keys(answers).length > 0) (question.current ?? headline.current)?.focus({ preventScroll: true }); }, [answers]);

  // The plain white page breaks when a price is picked. It also breaks for people who scroll on, or just wait.
  useEffect(() => {
    if (!isPlain()) return undefined;
    let seconds = 0;
    const clock = setInterval(() => { if (!document.hidden && ++seconds >= PLAIN_FOR_SECONDS) breakPage(); }, 1000);
    const onScroll = () => { if (scrollY > 8) breakPage(); };
    const onFocus = (event: FocusEvent) => { if (event.target instanceof Element && !event.target.closest('[data-plain-part]')) breakPage(); };
    addEventListener('scroll', onScroll, { passive: true });
    addEventListener('focusin', onFocus);
    return () => {
      clearInterval(clock);
      removeEventListener('scroll', onScroll);
      removeEventListener('focusin', onFocus);
      delete document.documentElement.dataset.plain;
    };
  }, []);

  const guess = (amount: string, button: HTMLElement) => {
    if (isBreaking) return;
    if (isPlain()) {
      const box = button.getBoundingClientRect();
      breakPage({ x: box.left + box.width / 2, y: box.top + box.height / 2 });
      setPrice(amount);
      return;
    }
    sky.rush(0.8);
    setIsBreaking(true);
    if (bubble.current) sky.burst(bubble.current.getBoundingClientRect(), 'rose', 0.4);
    setTimeout(() => {
      setPrice(amount);
      setIsBreaking(false);
      headline.current?.focus({ preventScroll: true });
    }, BREAK_MS);
  };

  return (
    <div data-plain-part>
    <section ref={section} aria-label="Example you can try" className="wide grid items-center gap-x-10 gap-y-8 pt-4 pb-14 lg:min-h-[calc(100dvh-4.5rem)] lg:grid-cols-[minmax(0,1fr)_minmax(0,27rem)] lg:pb-20 xl:grid-cols-[minmax(0,1fr)_minmax(0,31rem)]">
      <div>
        {price === null && <p data-plain-item className="land mb-5 max-w-2xl text-lg sm:text-xl">BriefReady turns vague client messages into clear briefs.</p>}
        <h1 ref={headline} data-plain-item tabIndex={-1} key={price === null ? 'ask' : next ? 'which' : 'done'} className={`headline outline-none ${price === null ? 'headline-short' : ''}`}>
          {price === null
            ? <Words accent="What would you charge?">A client sends you this.</Words>
            : next ? <Words accent="For which project?">{`${price}.`}</Words> : <Words accent="what you are pricing." tone="leaf">Now you know</Words>}
        </h1>
        <div key={price === null ? 'message' : 'answers'} className="land">

        {price === null ? (
          <>
            {/* Plain on purpose. This is what the start of every bad project looks like. */}
            <div ref={bubble} data-plain-item className={`mt-8 max-w-2xl rounded-2xl rounded-bl-sm bg-[#e4e6eb] px-5 py-4 font-[Arial,sans-serif] text-xl text-[#1c1e21] ${isBreaking ? 'breaking' : ''}`}>
              {SAMPLE_REQUESTS[0]!.message}
            </div>
            <div className="mt-7 grid grid-cols-3 gap-2 sm:flex sm:gap-3">
              {PRICES.map((amount) => <button key={amount} type="button" data-plain-item onClick={(event) => guess(amount, event.currentTarget)} className="button-main min-h-14 text-xl max-sm:px-1 sm:px-7">{amount}</button>)}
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
                  {next.choices.map((choice) => <button key={choice} type="button" onClick={() => { sky.rush(count === 3 ? 1 : 0.6); setAnswers((current) => ({ ...current, [next.id]: choice })); }} className="choice">{choice}</button>)}
                </div>
              </div>
            ) : (
              <ul className="on-sea mt-7 space-y-2 text-xl">
                {QUESTIONS.map((question) => (
                  <li key={question.id}><span className="text-mist">{review.points.find((point) => point.id === question.pointId)?.label}: </span><strong>{answers[question.id]}</strong></li>
                ))}
              </ul>
            )}
          </>
        )}
        <p className={`mt-7 flex flex-wrap items-center gap-x-7 gap-y-3 text-lg ${price === null ? '' : 'on-sea'}`}>
          <a href="#paste" data-plain-item className={price === null ? 'button-second' : next ? 'link-light' : 'button-main px-6'}>{price !== null && !next ? 'Try it on your own message' : 'Or paste your own message'}</a>
          {price !== null && <button type="button" className="link-light" onClick={() => { setPrice(null); setAnswers({}); }}>Start again</button>}
        </p>
        </div>
      </div>

      <div className="max-lg:-order-1 max-lg:hidden max-lg:data-[on=true]:block lg:self-start lg:pt-[5dvh]" data-on={price !== null}>
        {price === null
          ? <><PlainQuotation /><span aria-hidden="true" className="plain-hidden" data-star-goal><StarText tone="amber" behaviour="restless" className="text-[min(26rem,44dvh)]">?</StarText></span></>
          : (
            <div role="status">
              <span className="inline-block" data-star-goal><StarText tone={count === 1 ? 'leaf' : 'amber'} testId="hero-count" className="text-[7rem] sm:text-[11rem] lg:text-[min(16rem,34dvh)] xl:text-[min(19rem,34dvh)]">{String(count)}</StarText></span>
              <p className="mt-1 text-xl [text-shadow:0_1px_12px_#000] sm:text-2xl">{count === 1 ? 'project left. Now a price means something.' : count === 81 ? 'different projects fit those 13 words' : 'different projects still fit'}</p>
            </div>
          )}
      </div>
    </section>
    </div>
  );
}
