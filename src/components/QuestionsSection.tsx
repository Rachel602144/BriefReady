'use client';

import { type FormEvent, useId, useState } from 'react';
import { allQuestions, openQuestions } from '@/lib/brief/buildBrief';
import type { BriefChanges } from '@/lib/brief/changes';
import { questionAsText, questionsAsMessage } from '@/lib/brief/exportBrief';
import type { Priority, Review, ReviewQuestion } from '@/lib/review/types';
import { CopyButton } from './CopyButton';

const PRIORITY_NAMES: Record<Priority, { name: string; explanation: string }> = {
  critical: { name: 'Critical', explanation: 'Ask these before you give a price.' },
  important: { name: 'Important', explanation: 'Ask these before you start.' },
  optional: { name: 'Optional', explanation: 'Good to know.' },
};

interface QuestionsSectionProps {
  review: Review;
  changes: BriefChanges;
  onAnswer: (questionId: string, answer: string | null) => void;
}

export function QuestionsSection({ review, changes, onAnswer }: QuestionsSectionProps) {
  const open = openQuestions(review, changes);
  const openIds = new Set(open.map((question) => question.id));
  const shown = allQuestions(review, changes).filter((question) => openIds.has(question.id) || changes.answers[question.id]);
  return (
    <section id="questions" aria-labelledby="questions-title">
      <h2 id="questions-title" className="text-xl sm:text-2xl">2. Ask the client</h2>
      <p className="mt-2">Copy the questions into your chat. When the client replies, click their answer here and the brief updates.</p>
      <div className="mt-4 flex flex-wrap gap-3">
        {open.length > 0
          ? <CopyButton look="main" text={questionsAsMessage(open)}>{open.length === 1 ? 'Copy the question as a message' : `Copy all ${open.length} questions as a message`}</CopyButton>
          : <p className="rounded-lg bg-leaf-wash px-4 py-3 font-semibold text-leaf-deep">Nothing is left to ask.</p>}
      </div>
      <div className="mt-6 space-y-7">
        {(Object.keys(PRIORITY_NAMES) as Priority[]).map((priority) => {
          const questions = shown.filter((question) => question.priority === priority);
          if (questions.length === 0) return null;
          return (
            <div key={priority}>
              <h3><span className="font-bold">{PRIORITY_NAMES[priority].name}</span> <span className="text-soft">{PRIORITY_NAMES[priority].explanation}</span></h3>
              <ul className="mt-3 space-y-3">
                {questions.map((question) => <QuestionCard key={question.id} question={question} answer={changes.answers[question.id]} onAnswer={onAnswer} />)}
              </ul>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function QuestionCard({ question, answer, onAnswer }: { question: ReviewQuestion; answer: string | undefined; onAnswer: QuestionsSectionProps['onAnswer'] }) {
  const inputId = useId();
  const [ownWords, setOwnWords] = useState('');
  const saveOwnWords = (event: FormEvent) => {
    event.preventDefault();
    if (ownWords.trim()) onAnswer(question.id, ownWords.trim());
  };

  if (answer) {
    return (
      <li className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 rounded-xl border border-line bg-leaf-wash px-4 py-3 sm:px-5">
        <p><span className="text-soft">{question.question}</span> <strong className="block [overflow-wrap:anywhere]">{answer}</strong></p>
        <button type="button" className="button-text" onClick={() => { setOwnWords(''); onAnswer(question.id, null); }} aria-label={`Change the answer to: ${question.question}`}>Change</button>
      </li>
    );
  }
  return (
    <li className="rounded-xl border border-line bg-white p-4 sm:p-5">
      <div className="flex items-start justify-between gap-4">
        <h4 className="text-lg font-bold [overflow-wrap:anywhere]">{question.question}</h4>
        <CopyButton look="text" text={questionAsText(question)} describedAs={`Copy the question: ${question.question}`}>Copy</CopyButton>
      </div>
      <p className="mt-0.5 text-soft">{question.whyItMatters}</p>
      <div role="group" aria-label={`The client’s answer to: ${question.question}`} className="mt-3 flex flex-wrap gap-2">
        {question.choices.map((choice) => (
          <button key={choice} type="button" className="min-h-11 rounded-lg border border-[#8f9cc4] px-3.5 py-2 text-left font-semibold hover:border-ink hover:bg-paper" onClick={() => onAnswer(question.id, choice)}>{choice}</button>
        ))}
        <form onSubmit={saveOwnWords} className="flex min-w-60 flex-1 gap-2">
          <label htmlFor={inputId} className="sr-only">The client’s own words</label>
          <input id={inputId} value={ownWords} maxLength={500} onChange={(event) => setOwnWords(event.target.value)} placeholder="Or type the client’s reply" className="min-h-11 w-full min-w-0 rounded-lg border border-[#8f9cc4] bg-white px-3 placeholder:text-[#5f6a92]" />
          {ownWords.trim() && <button type="submit" className="button-plain">Save</button>}
        </form>
      </div>
    </li>
  );
}
