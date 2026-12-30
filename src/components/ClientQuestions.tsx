'use client';

import { type FormEvent, useCallback, useEffect, useId, useRef, useState } from 'react';
import type { ClientAnswers, ClientQuestion } from '@/lib/brief/clientLink';

const NEXT_AFTER_MS = 500;
const TRY_AGAIN_AFTER_MS = 3_000;
const LONG_MESSAGE = 160;

type Delivery = 'none' | 'sending' | 'arrived' | 'waiting' | 'off';

/** Sends one answer after another. While the phone has no signal it keeps trying, so a tap is never lost while the page is open. */
function useDelivery(linkId: string) {
  const [delivery, setDelivery] = useState<Delivery>('none');
  const waiting = useRef(new Map<string, string>());
  const isBusy = useRef(false);

  const put = useCallback((body: unknown) => fetch(`/api/links/${linkId}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), keepalive: true }), [linkId]);
  // Only a real visit counts. The little preview that chat apps make of a link does not run this.
  useEffect(() => { put({ hasOpened: true }).catch(() => undefined); }, [put]);

  const send = useCallback(async (questionId: string, text: string) => {
    waiting.current.set(questionId, text);
    if (isBusy.current) return;
    isBusy.current = true;
    while (waiting.current.size > 0) {
      const [nextId, nextText] = [...waiting.current][0]!;
      setDelivery((current) => (current === 'waiting' ? current : 'sending'));
      try {
        const response = await put({ questionId: nextId, text: nextText });
        if (response.status === 404) { setDelivery('off'); return; }
        if (!response.ok) throw new Error('not saved');
        if (waiting.current.get(nextId) === nextText) waiting.current.delete(nextId);
      } catch {
        setDelivery('waiting');
        await new Promise((done) => setTimeout(done, TRY_AGAIN_AFTER_MS));
      }
    }
    isBusy.current = false;
    setDelivery('arrived');
  }, [put]);

  return { delivery, send };
}

interface ClientQuestionsProps {
  id: string;
  request: string;
  questions: ClientQuestion[];
  saved: ClientAnswers;
}

/** One question at a time, in the client's own language: no priorities, no technical words, nothing to install. */
export function ClientQuestions({ id, request, questions, saved }: ClientQuestionsProps) {
  const ownId = useId();
  const { delivery, send } = useDelivery(id);
  const [answers, setAnswers] = useState<Record<string, string>>(() => Object.fromEntries(Object.entries(saved).map(([questionId, answer]) => [questionId, answer.text])));
  const [position, setPosition] = useState(() => { const open = questions.findIndex((question) => !saved[question.id]); return open === -1 ? questions.length : open; });
  const [ownWords, setOwnWords] = useState('');
  const heading = useRef<HTMLHeadingElement>(null);
  const hasMoved = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    if (!hasMoved.current) return;
    window.scrollTo({ top: 0, behavior: 'instant' });
    heading.current?.focus({ preventScroll: true });
  }, [position]);

  const current = questions[position];
  const taken = current && answers[current.id];
  const open = questions.filter((question) => !answers[question.id]);

  const goTo = (next: number) => {
    clearTimeout(timer.current);
    hasMoved.current = true;
    setOwnWords('');
    setPosition(next);
  };
  /** The next question without an answer. Then the overview at the end. */
  const nextOpen = (known: Record<string, string>) => {
    const next = questions.findIndex((question, index) => index > position && !known[question.id]);
    return next === -1 ? questions.length : next;
  };
  const answer = (text: string) => {
    if (!current) return;
    const known = { ...answers, [current.id]: text };
    setAnswers(known);
    void send(current.id, text);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => goTo(nextOpen(known)), NEXT_AFTER_MS);
  };
  const saveOwnWords = (event: FormEvent) => {
    event.preventDefault();
    if (ownWords.trim()) answer(ownWords.trim());
  };

  if (delivery === 'off') {
    return (
      <div className="client-page"><div className="client-column justify-center">
        <h1 className="text-3xl">This link was turned off</h1>
        <p className="mt-4 text-lg">Your last answer did not arrive. Please write to the person who sent you this link.</p>
      </div></div>
    );
  }

  return (
    <div className="client-page">
      <div className="client-column">
        <div className="flex items-baseline justify-between gap-4 font-semibold">
          <h1 className="font-body text-base font-semibold tracking-normal">Questions about your project</h1>
          <p className="shrink-0">{current ? `${position + 1} of ${questions.length}` : 'Done'}</p>
        </div>
        <div aria-hidden="true" className="mt-3 h-1.5 overflow-hidden rounded-full bg-[#e4dcc8]"><div className="h-full rounded-full bg-amber transition-[width] duration-500" style={{ width: `${((questions.length - open.length) / questions.length) * 100}%` }} /></div>

        {current ? (
          <div key={current.id} className="flex flex-1 flex-col pt-7">
            {position === 0 && (
              <div className="mb-7">
                <p className="text-lg">Before the work starts, tap what fits. Your answers go straight to the person who sent you this link.</p>
                {request.length > LONG_MESSAGE
                  ? <details className="client-said"><summary>You wrote: “{request.slice(0, LONG_MESSAGE).trim()}…”</summary><p className="mt-2 whitespace-pre-wrap">{request}</p></details>
                  : <p className="client-said">You wrote: “{request}”</p>}
              </div>
            )}
            <h2 ref={heading} tabIndex={-1} className="focus-in text-[1.625rem] outline-none [overflow-wrap:anywhere] sm:text-3xl">{current.question}</h2>
            <div role="group" aria-label={`Your answer to: ${current.question}`} className="mt-6 space-y-3">
              {current.choices.map((choice) => (
                <button key={choice} type="button" onClick={() => answer(choice)} aria-pressed={taken === choice} className="client-choice">{choice}<Tick /></button>
              ))}
              <form onSubmit={saveOwnWords} className="flex gap-2">
                <label htmlFor={ownId} className="sr-only">Your own words</label>
                <input
                  id={ownId} value={ownWords} maxLength={500} onChange={(event) => setOwnWords(event.target.value)} enterKeyHint="send" autoComplete="off"
                  placeholder={taken && !current.choices.includes(taken) ? taken : 'Something else? Write it here'}
                  className="min-h-16 w-full min-w-0 rounded-2xl border-2 border-[#8f9cc4] bg-white px-5 text-lg placeholder:text-[#5b668f]"
                />
                {ownWords.trim() && <button type="submit" className="button-main shrink-0 rounded-2xl px-6 text-lg">Send</button>}
              </form>
            </div>
            <div className="mt-6 flex justify-between gap-6">
              {position > 0 ? <button type="button" className="client-link" onClick={() => goTo(position - 1)}>Back</button> : <span />}
              <button type="button" className="client-link" onClick={() => goTo(taken ? position + 1 : nextOpen(answers))}>{taken ? 'Next' : 'I’m not sure yet'}</button>
            </div>
          </div>
        ) : (
          <div className="flex flex-1 flex-col pt-9">
            <h2 ref={heading} tabIndex={-1} className="focus-in text-3xl outline-none">{open.length === 0 ? 'Thank you. That is everything.' : 'Thank you.'}</h2>
            <p className="mt-3 text-lg">
              {open.length === 0 ? 'You can close this page. If you change your mind, open the same link again.' : `${open.length === 1 ? '1 question is' : `${open.length} questions are`} still open. You can answer now, or open the same link later.`}
            </p>
            <ul className="mt-7 border-t-2 border-[#e4dcc8]">
              {questions.map((question, index) => (
                <li key={question.id} className="flex items-start justify-between gap-4 border-b-2 border-[#e4dcc8] py-4">
                  <div className="min-w-0 [overflow-wrap:anywhere]">
                    <p>{question.question}</p>
                    <p className={`mt-1 text-lg font-bold ${answers[question.id] ? 'text-leaf-deep' : 'text-rose-deep'}`}>{answers[question.id] ?? 'Not answered yet'}</p>
                  </div>
                  <button type="button" className="client-link shrink-0" onClick={() => goTo(index)} aria-label={`${answers[question.id] ? 'Change' : 'Answer'}: ${question.question}`}>{answers[question.id] ? 'Change' : 'Answer'}</button>
                </li>
              ))}
            </ul>
          </div>
        )}

        <p role="status" className={`mt-8 min-h-7 font-semibold ${delivery === 'waiting' ? 'text-rose-deep' : 'text-leaf-deep'}`}>
          {{ none: '', off: '', sending: 'Sending', arrived: 'Your answer has arrived', waiting: 'No connection right now. Leave this page open, it keeps trying.' }[delivery]}
        </p>
        <p className="mt-2 text-[0.9375rem] text-soft">Made with BriefReady. Anyone who has this link can see your message and answer. It stops working after 30 days.</p>
      </div>
    </div>
  );
}

const Tick = () => <svg aria-hidden="true" viewBox="0 0 24 24" className="client-tick"><circle cx="12" cy="12" r="12" fill="#17603b" /><path d="m6.8 12.4 3.6 3.5 6.9-7.6" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>;
