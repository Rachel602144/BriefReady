'use client';

import { type FormEvent, useId, useState } from 'react';
import type { BriefChanges } from '@/lib/brief/changes';
import { questionAsText } from '@/lib/brief/exportBrief';
import type { Priority, ReviewQuestion } from '@/lib/review/types';
import { CopyButton } from './CopyButton';

export const PRIORITY_NAMES: Record<Priority, { name: string; explanation: string }> = {
  critical: { name: 'Critical', explanation: 'Ask these before you give a price.' },
  important: { name: 'Important', explanation: 'Ask these before you start.' },
  optional: { name: 'Optional', explanation: 'Good to know.' },
};

interface QuestionListProps {
  questions: ReviewQuestion[];
  answers: BriefChanges['answers'];
  onAnswer: (questionId: string, answer: string | null) => void;
}

/** Every question at once, for people who want to scan or copy them. */
export function QuestionList({ questions, answers, onAnswer }: QuestionListProps) {
  return (
    <div className="space-y-6">
      {(Object.keys(PRIORITY_NAMES) as Priority[]).map((priority) => {
        const group = questions.filter((question) => question.priority === priority);
        if (group.length === 0) return null;
        return (
          <div key={priority}>
            <h3><span className="font-bold">{PRIORITY_NAMES[priority].name}</span> <span className="text-mist">{PRIORITY_NAMES[priority].explanation}</span></h3>
            <ul className="mt-3 space-y-3">
              {group.map((question) => <QuestionCard key={question.id} question={question} answer={answers[question.id]} onAnswer={onAnswer} />)}
            </ul>
          </div>
        );
      })}
    </div>
  );
}

function QuestionCard({ question, answer, onAnswer }: { question: ReviewQuestion; answer: string | undefined; onAnswer: QuestionListProps['onAnswer'] }) {
  const inputId = useId();
  const [ownWords, setOwnWords] = useState('');
  const saveOwnWords = (event: FormEvent) => {
    event.preventDefault();
    if (ownWords.trim()) onAnswer(question.id, ownWords.trim());
  };

  if (answer) {
    return (
      <li className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 rounded-xl bg-leaf-wash px-4 text-ink py-3 sm:px-5">
        <p><span className="text-soft">{question.question}</span> <strong className="block [overflow-wrap:anywhere]">{answer}</strong></p>
        <button type="button" className="button-text" onClick={() => { setOwnWords(''); onAnswer(question.id, null); }} aria-label={`Change the answer to: ${question.question}`}>Change</button>
      </li>
    );
  }
  return (
    <li className="sheet p-4 sm:p-5">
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
