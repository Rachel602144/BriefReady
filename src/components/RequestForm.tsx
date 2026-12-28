'use client';

import { type FormEvent, type KeyboardEvent, useId } from 'react';
import { MAX_REQUEST_LENGTH } from '@/lib/review/limits';
import { SAMPLE_REQUESTS } from './samples';

interface RequestFormProps {
  message: string;
  isReading: boolean;
  isSlow: boolean;
  error: string | null;
  onMessageChange: (message: string) => void;
  onSubmit: () => void;
}

export function RequestForm({ message, isReading, isSlow, error, onMessageChange, onSubmit }: RequestFormProps) {
  const fieldId = useId();
  const tooLong = message.length > MAX_REQUEST_LENGTH;
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!isReading) onSubmit();
  };
  const submitWithKeyboard = (event: KeyboardEvent) => {
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) submit(event);
  };

  return (
    <section className="on-navy bg-navy text-white">
      <div className="mx-auto max-w-4xl px-4 pt-10 pb-14 sm:px-6 sm:pt-16 sm:pb-20">
        <h1 className="text-[1.75rem] sm:text-4xl lg:text-[2.75rem]">See what your client said, and what they didn’t</h1>
        <p className="mt-5 max-w-2xl text-lg text-[#d5dcf5] sm:text-xl">
          Paste a project request from a chat or an email. You get the agreed points with proof, the vague words, the missing decisions and the questions to send back.
        </p>

        <form onSubmit={submit} className="mt-8" noValidate>
          <label htmlFor={fieldId} className="font-semibold">The client’s message</label>
          <textarea
            id={fieldId} value={message} onChange={(event) => onMessageChange(event.target.value)} onKeyDown={submitWithKeyboard}
            rows={7} aria-invalid={Boolean(error) || tooLong} aria-describedby={`${fieldId}-help ${fieldId}-error`}
            placeholder="Hi, I need a website for my…"
            className="mt-2 block w-full resize-y rounded-2xl rounded-bl-sm border-2 border-transparent bg-white p-4 text-lg text-ink placeholder:text-[#6b76a0] sm:p-5"
          />
          <div id={`${fieldId}-error`} role="alert">
            {(error || tooLong) && (
              <p className="mt-3 rounded-lg bg-rose-wash px-4 py-3 font-semibold text-rose-deep">
                {tooLong ? `This message is ${(message.length - MAX_REQUEST_LENGTH).toLocaleString('en-IN')} characters too long. Keep the part that describes the project.` : error}
              </p>
            )}
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3">
            <button type="submit" disabled={isReading || tooLong} className="button-main min-w-52 px-7 text-lg">{isReading ? 'Reading the message' : 'Review this message'}</button>
            <p id={`${fieldId}-help`} className="text-[0.9375rem] text-[#c3ccec]">
              {message.length.toLocaleString('en-IN')} of {MAX_REQUEST_LENGTH.toLocaleString('en-IN')} characters
            </p>
          </div>
          <p role="status" className="mt-3 min-h-6 text-[#d5dcf5]">
            {isReading && (isSlow ? 'Still reading. If the AI takes too long, BriefReady finishes with its built-in rules.' : 'Finding what the client said, then checking every quote.')}
          </p>
        </form>

        <div className="mt-4">
          <p id={`${fieldId}-samples`} className="font-semibold">No message yet? Try one of ours</p>
          <ul aria-labelledby={`${fieldId}-samples`} className="mt-3 flex flex-wrap gap-2">
            {SAMPLE_REQUESTS.map((sample) => (
              <li key={sample.name}>
                <button type="button" disabled={isReading} onClick={() => onMessageChange(sample.message)} className="min-h-11 rounded-lg border border-[#6f7dba] px-4 py-2 font-semibold text-white hover:bg-navy-raised disabled:opacity-60">
                  {sample.name}
                </button>
              </li>
            ))}
          </ul>
        </div>
        <p className="mt-8 max-w-2xl text-[0.9375rem] text-[#c3ccec]">
          Google’s Gemini AI reads the text you paste, and Google may use free-tier text to improve its products. Leave out names, phone numbers and anything private.
        </p>
      </div>
    </section>
  );
}
