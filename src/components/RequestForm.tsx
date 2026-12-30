'use client';

import { type FormEvent, type KeyboardEvent, useEffect, useId } from 'react';
import { sky } from '@/lib/sky/engine';
import { sea } from '@/lib/sky/sea';
import { MAX_REQUEST_LENGTH } from '@/lib/review/limits';
import { FoolTheCheck } from './FoolTheCheck';
import { HeroGame } from './HeroGame';
import { SAMPLE_REQUESTS } from './samples';
import { Words } from './Words';

interface RequestFormProps {
  message: string;
  isReading: boolean;
  isSlow: boolean;
  error: string | null;
  onMessageChange: (message: string) => void;
  onSubmit: () => void;
  onSample: (message: string) => void;
}

export function RequestForm({ message, isReading, isSlow, error, onMessageChange, onSubmit, onSample }: RequestFormProps) {
  const fieldId = useId();
  const tooLong = message.length > MAX_REQUEST_LENGTH;
  useEffect(() => {
    if (!isReading) return undefined;
    window.scrollTo({ top: 0 });
    sky.rush(1);
    sky.cruise(true);
    sea.fly(true);
    return () => { sky.cruise(false); sea.fly(false); };
  }, [isReading]);

  // A problem is explained next to the message, so the page goes back there.
  useEffect(() => { if (error) document.getElementById('paste')?.scrollIntoView(); }, [error]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!isReading) onSubmit();
  };
  const submitWithKeyboard = (event: KeyboardEvent) => {
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) submit(event);
  };

  return (
    <>
      {!isReading && <HeroGame />}
      <section id="paste" aria-labelledby={`${fieldId}-title`} className="mx-auto flex max-w-5xl flex-col justify-center px-4 py-14 sm:px-6 lg:min-h-dvh lg:py-8">
        <h2 id={`${fieldId}-title`} className={`headline ${isReading ? '' : 'headline-short words-on-scroll'}`}>{isReading ? <Words accent="every word.">Reading</Words> : <Words accent="client message.">Paste a</Words>}</h2>
        <p className="mt-4 max-w-3xl text-xl text-mist" role="status">
          {isReading
            ? isSlow ? 'Still reading. If the AI takes too long, BriefReady finishes with its built-in rules.' : 'Finding what the client said, then checking every quote.'
            : 'See what is agreed, what is vague and what is missing, with the client’s own words as proof. Then send the questions and copy the brief.'}
        </p>

        {isReading ? (
          <div className="relative mt-8 panel overflow-hidden rounded-3xl rounded-bl-md p-6 sm:p-8">
            <p className="max-h-[50dvh] overflow-hidden text-xl leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere] sm:text-2xl sm:leading-relaxed">{message}</p>
            <span aria-hidden="true" className="scan" />
          </div>
        ) : (
          <>
            <form onSubmit={submit} className="mt-6" noValidate>
              <label htmlFor={fieldId} className="font-semibold">The client’s message</label>
              <textarea
                id={fieldId} value={message} onChange={(event) => onMessageChange(event.target.value)} onKeyDown={submitWithKeyboard}
                rows={6} aria-invalid={Boolean(error) || tooLong} aria-describedby={`${fieldId}-help ${fieldId}-error`}
                placeholder="Hi, I need a website for my…"
                className="sheet mt-2 block h-[clamp(8rem,24dvh,13rem)] w-full resize-y rounded-bl-sm p-5 text-xl placeholder:text-[#6b76a0]"
              />
              <div id={`${fieldId}-error`} role="alert">
                {(error || tooLong) && (
                  <p className="mt-3 rounded-lg bg-rose-wash px-4 py-3 font-semibold text-rose-deep">
                    {tooLong ? `This message is ${(message.length - MAX_REQUEST_LENGTH).toLocaleString('en-IN')} characters too long. Keep the part that describes the project.` : error}
                  </p>
                )}
              </div>
              <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3">
                <button type="submit" disabled={tooLong} className="button-main min-h-14 px-8 text-xl">Review this message</button>
                <p id={`${fieldId}-help`} className="text-[0.9375rem] text-mist">{message.length.toLocaleString('en-IN')} of {MAX_REQUEST_LENGTH.toLocaleString('en-IN')} characters</p>
              </div>
            </form>
            <p id={`${fieldId}-samples`} className="mt-7 font-semibold">No message yet? Review one of ours</p>
            <ul aria-labelledby={`${fieldId}-samples`} className="mt-3 flex flex-wrap gap-2">
              {SAMPLE_REQUESTS.map((sample) => (
                <li key={sample.name}><button type="button" onClick={() => onSample(sample.message)} className="min-h-11 rounded-lg border border-white/45 bg-navy-raised/60 px-4 py-2 font-semibold hover:bg-white hover:text-ink">{sample.name}</button></li>
              ))}
            </ul>
            <p className="mt-7 max-w-2xl text-[0.9375rem] text-mist">
              Google’s Gemini AI reads the text you paste, and Google may use free-tier text to improve its products. Leave out names, phone numbers and anything private.
            </p>
          </>
        )}
      </section>
      {!isReading && <FoolTheCheck />}
    </>
  );
}
