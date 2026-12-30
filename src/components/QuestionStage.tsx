'use client';

import { type FormEvent, type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { allQuestions, openQuestions, possibleProjects, verdict } from '@/lib/brief/buildBrief';
import type { BriefChanges } from '@/lib/brief/changes';
import { questionAsText, questionsAsMessage } from '@/lib/brief/exportBrief';
import type { Review } from '@/lib/review/types';
import { sky } from '@/lib/sky/engine';
import { sea } from '@/lib/sky/sea';
import { CopyButton } from './CopyButton';
import { PRIORITY_NAMES, QuestionList } from './QuestionList';
import { StarText } from './StarText';

const NEXT_AFTER_MS = 750;

interface QuestionStageProps {
  review: Review;
  changes: BriefChanges;
  /** The brief has the page to itself. The questions wait, and keep their place. */
  isHidden: boolean;
  /** The link the client answers on. Null on a site without a database. `panel` is there once the link is made. */
  link: { panel: ReactNode | null; isBusy: boolean; problem: string | null; onMake: () => void } | null;
  onAnswer: (questionId: string, answer: string | null) => void;
  onTurnTo: (step: 'questions' | 'brief') => void;
}

/** One question at a time, in big letters. Answer with a tap, or with the keys 1, 2 and 3. Or let the client do it on their own phone. */
export function QuestionStage({ review, changes, isHidden, link, onAnswer, onTurnTo }: QuestionStageProps) {
  const ownId = useId();
  const [currentId, setCurrentId] = useState<string | null>(null);
  const hasLink = Boolean(link?.panel);
  const [chosenView, setView] = useState<'one' | 'list' | 'link'>(hasLink ? 'link' : 'one');
  const view = chosenView === 'link' && !hasLink ? 'one' : chosenView;
  // A new link is what the freelancer wants to see next. Without one, the questions come back.
  useEffect(() => setView(hasLink ? 'link' : 'one'), [hasLink]);
  const [ownWords, setOwnWords] = useState('');
  const stage = useRef<HTMLElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const hasMovedOn = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const open = openQuestions(review, changes);
  const openIds = new Set(open.map((question) => question.id));
  const questions = allQuestions(review, changes).filter((question) => openIds.has(question.id) || changes.answers[question.id]);
  const current = questions.find((question) => question.id === currentId) ?? open[0] ?? null;
  const position = current ? questions.indexOf(current) : -1;
  const taken = current ? changes.answers[current.id] : undefined;
  // The button that was pressed is gone, so the focus moves to the new question. Keyboards and screen readers keep their place.
  useEffect(() => {
    if (!hasMovedOn.current) return;
    hasMovedOn.current = false;
    heading.current?.focus({ preventScroll: true });
  }, [current?.id]);
  const isFinished = current === null && view === 'one';
  const lastWords = useRef<HTMLDivElement>(null);
  useEffect(() => (isFinished && !isHidden && lastWords.current ? sea.keepClear(lastWords.current) : undefined), [isFinished, isHidden]);
  const { count } = possibleProjects(review, changes);
  const state = verdict(review, changes).verdict;

  const goTo = (id: string | null) => {
    clearTimeout(timer.current);
    setOwnWords('');
    setCurrentId(id);
  };
  const answer = (text: string) => {
    if (!current) return;
    sky.rush(0.6);
    onAnswer(current.id, text);
    setCurrentId(current.id); // stay a moment, so the chosen answer and the brief can both be seen changing
    const following = [...questions.slice(position + 1), ...questions.slice(0, position)].find((question) => openIds.has(question.id));
    clearTimeout(timer.current);
    timer.current = setTimeout(() => { hasMovedOn.current = true; setOwnWords(''); setCurrentId(following?.id ?? null); }, NEXT_AFTER_MS);
  };

  useEffect(() => {
    if (view !== 'one') return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || (event.target instanceof HTMLElement && event.target.closest('input, textarea, select, [contenteditable]'))) return;
      const box = stage.current?.getBoundingClientRect();
      if (!box || box.top > innerHeight * 0.6 || box.bottom < innerHeight * 0.3) return;
      const choice = current?.choices[Number(event.key) - 1];
      if (choice) answer(choice);
      else if (event.key === 'ArrowRight' && questions[position + 1]) goTo(questions[position + 1]!.id);
      else if (event.key === 'ArrowLeft' && questions[position - 1]) goTo(questions[position - 1]!.id);
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  });

  const toBrief = <button type="button" className="button-main min-h-14 px-7 text-xl" onClick={() => onTurnTo('brief')}>See the finished brief</button>;

  const saveOwnWords = (event: FormEvent) => {
    event.preventDefault();
    if (ownWords.trim()) answer(ownWords.trim());
  };

  return (
    <section ref={stage} id="questions" aria-labelledby="questions-title" hidden={isHidden} className="flex flex-col">
      <h2 id="questions-title" tabIndex={-1} className="text-2xl outline-none sm:text-3xl">2. Ask the client</h2>
      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2">
        {hasLink && view !== 'link' && <button type="button" className="button-main" onClick={() => setView('link')}>Show the client’s link</button>}
        {open.length > 0 && <CopyButton look={link ? 'plain' : 'main'} text={questionsAsMessage(open)}>{open.length === 1 ? 'Copy the question as a message' : `Copy all ${open.length} questions as a message`}</CopyButton>}
        {questions.length > 0 && <button type="button" className="link-light" onClick={() => setView(view === 'one' ? 'list' : 'one')}>{{ one: 'Show all as a list', list: 'One at a time', link: 'Enter an answer yourself' }[view]}</button>}
      </div>
      {link?.problem && <p role="alert" className="mt-3 rounded-lg bg-rose-wash px-4 py-3 font-semibold text-rose-deep">{link.problem}</p>}

      <div className="mt-7 flex flex-wrap items-end justify-between gap-x-4 gap-y-4">
        <p className="flex items-end gap-4" role="status">
          <StarText tone={state === 'ready' ? 'leaf' : 'amber'} testId="project-count" className="text-[5.5rem] sm:text-[8.5rem]">{String(count)}</StarText>
          <span className="pb-2 text-lg leading-snug">{count === 1 ? <>project left on<br />the big questions</> : <>different projects<br />still fit</>}</span>
        </p>
        {link && !hasLink && open.length > 0 && (
          <div className="pb-2 sm:max-w-48">
            <p className="mb-2 text-mist">Or let them tap the answers on a phone.</p>
            <button type="button" className="button-main" onClick={() => { goTo(null); link.onMake(); }} disabled={link.isBusy}>{link.isBusy ? 'Making the link' : 'Make a client link'}</button>
          </div>
        )}
      </div>

      {view === 'link' ? <>{link?.panel}{open.length === 0 && <p className="mt-6">{toBrief}</p>}</> : view === 'list' ? <div className="mt-6"><QuestionList questions={questions} answers={changes.answers} onAnswer={onAnswer} />{open.length === 0 && <p className="mt-6">{toBrief}</p>}</div> : current ? (
        <div key={current.id} className="mt-6">
          <p className="text-mist"><strong className="text-white">{PRIORITY_NAMES[current.priority].name}.</strong> {PRIORITY_NAMES[current.priority].explanation}</p>
          <h3 ref={heading} tabIndex={-1} className="font-display focus-in mt-2 text-2xl outline-none [overflow-wrap:anywhere] sm:text-3xl">{current.question}</h3>
          <p className="mt-2 text-lg text-mist">{current.whyItMatters}</p>
          <div role="group" aria-label={`The client’s answer to: ${current.question}`} className="mt-5 space-y-2.5">
            {current.choices.map((choice, index) => (
              <button key={choice} type="button" onClick={() => answer(choice)} className={`choice ${taken === choice ? 'choice-taken' : ''}`}>
                <span className="key max-sm:hidden" aria-hidden="true">{index + 1}</span>{choice}
              </button>
            ))}
            <form onSubmit={saveOwnWords} className="flex gap-2">
              <label htmlFor={ownId} className="sr-only">The client’s own words</label>
              <input
                id={ownId} value={ownWords} maxLength={500} onChange={(event) => setOwnWords(event.target.value)}
                placeholder={taken && !current.choices.includes(taken) ? taken : 'Or type the client’s reply'}
                className="min-h-14 w-full min-w-0 rounded-[0.875rem] border border-white/45 bg-transparent px-5 text-lg placeholder:text-mist"
              />
              {ownWords.trim() && <button type="submit" className="button-main">Save</button>}
            </form>
          </div>
          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2">
            <ol className="flex flex-wrap items-center gap-1" aria-label="Questions">
              {questions.map((question, index) => {
                const isDone = !openIds.has(question.id);
                return (
                  <li key={question.id}>
                    <button
                      type="button" onClick={() => goTo(question.id)} aria-current={question.id === current.id ? 'step' : undefined}
                      aria-label={`Question ${index + 1}${isDone ? ', answered' : ''}`} className="grid size-7 place-items-center"
                    >
                      <span className={`block size-3 rounded-full transition-transform ${isDone ? 'bg-[#6fe8a0]' : 'bg-white/45'} ${question.id === current.id ? 'scale-150 ring-2 ring-white' : ''}`} />
                    </button>
                  </li>
                );
              })}
            </ol>
            <CopyLink text={questionAsText(current)} question={current.question} />
            {taken && <button type="button" className="link-light" onClick={() => { clearTimeout(timer.current); onAnswer(current.id, null); }}>Clear this answer</button>}
          </div>
        </div>
      ) : (
        <div ref={lastWords} className="mt-6">
          <h3 ref={heading} tabIndex={-1} className="font-display focus-in text-2xl outline-none sm:text-3xl">Nothing is left to ask.</h3>
          <p className="mt-2 text-lg text-mist">Read the brief once, send it to the client, and give your price.</p>
          <p className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3">
            {toBrief}
            {questions.length > 0 && <button type="button" className="link-light" onClick={() => goTo(questions[0]!.id)}>Go through the answers again</button>}
          </p>
        </div>
      )}
    </section>
  );
}

function CopyLink({ text, question }: { text: string; question: string }) {
  return <span className="[&_button]:text-white [&_button:hover]:text-amber [&_button]:text-base"><CopyButton look="text" text={text} describedAs={`Copy the question: ${question}`}>Copy this question</CopyButton></span>;
}
