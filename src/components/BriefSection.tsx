'use client';

import { useEffect, useId, useLayoutEffect, useRef } from 'react';
import { type Brief, buildBrief, type LineSource, openQuestions, suggestedTitle, verdict } from '@/lib/brief/buildBrief';
import type { BriefChanges, BriefSectionId } from '@/lib/brief/changes';
import { answeredOnLink } from '@/lib/brief/clientLink';
import { briefAsMarkdown, briefAsText } from '@/lib/brief/exportBrief';
import type { Review } from '@/lib/review/types';
import { sea } from '@/lib/sky/sea';
import { CopyButton } from './CopyButton';
import { LocalTime } from './LocalTime';

const SOURCE_NAMES: Record<LineSource, { name: string; look: string }> = {
  quote: { name: 'Client’s words', look: 'text-sky-deep' },
  answer: { name: 'Client’s answer', look: 'text-leaf-deep' },
  open: { name: 'Still open', look: 'text-rose-deep' },
  corrected: { name: 'Marked clear by you', look: 'text-soft' },
  edited: { name: 'Edited by you', look: 'text-soft' },
  added: { name: 'Added by you', look: 'text-soft' },
};

const BY_YOU: LineSource[] = ['edited', 'added', 'corrected'];

interface BriefSectionProps {
  review: Review;
  changes: BriefChanges;
  onChange: (update: (changes: BriefChanges) => BriefChanges) => void;
  /** True when the brief fills the page, as the last of the three steps. Otherwise it is a small live sheet beside the questions. */
  isPage: boolean;
  onTurnTo: (step: 'questions' | 'brief') => void;
}

export function BriefSection({ review, changes, onChange, isPage, onTurnTo }: BriefSectionProps) {
  const brief = buildBrief(review, changes);
  const open = openQuestions(review, changes);
  const checklistId = useId();
  const { critical, important, verdict: state } = verdict(review, changes);
  const sheet = useRef<HTMLDivElement>(null);
  const lastAnswers = useRef(changes.answers);

  // When an answer arrives, bring its line into view inside the sheet. The page itself does not move.
  useEffect(() => {
    const [changedId, changedAnswer] = Object.entries(changes.answers).find(([id, answer]) => lastAnswers.current[id] !== answer) ?? [];
    lastAnswers.current = changes.answers;
    const box = sheet.current;
    if (!changedId || !box || box.scrollHeight <= box.clientHeight) return;
    const line = [...box.querySelectorAll<HTMLElement>('[data-source="answer"]')].find((entry) => `question-${entry.dataset.line}` === changedId || entry.querySelector('textarea')?.value === changedAnswer);
    if (line) box.scrollTo({ top: line.offsetTop - box.clientHeight / 3 });
  }, [changes.answers]);

  // As a full page, the sheet stands in the sea and the sun comes up behind it.
  useEffect(() => {
    if (!isPage) return undefined;
    sea.present(sheet.current);
    return () => sea.present(null);
  }, [isPage]);

  const editLine = (id: string, source: LineSource, value: string) => onChange((current) => (source === 'added'
    ? { ...current, addedLines: current.addedLines.map((line) => (line.id === id ? { ...line, text: value } : line)) }
    : { ...current, edits: { ...current.edits, [id]: value } }));
  const undoEdit = (id: string) => onChange((current) => {
    const { [id]: _removed, ...edits } = current.edits;
    return { ...current, edits };
  });
  const removeLine = (id: string, source: LineSource) => onChange((current) => (source === 'added'
    ? { ...current, addedLines: current.addedLines.filter((line) => line.id !== id) }
    : { ...current, removedLines: [...current.removedLines, id] }));
  const addLine = (section: BriefSectionId) => onChange((current) => ({ ...current, addedLines: [...current.addedLines, { id: `added-${crypto.randomUUID()}`, section, text: '' }] }));
  const tick = (id: string, isTicked: boolean) => onChange((current) => ({ ...current, tickedItems: isTicked ? [...current.tickedItems, id] : current.tickedItems.filter((item) => item !== id) }));

  const isReady = state === 'ready';
  const openText = critical > 0 ? `${critical} critical open` : important > 0 ? `${important} important open` : 'Ready to price';
  const lines = brief.sections.flatMap((section) => section.lines);
  const origins = ([['quote', 'in the client’s words'], ['answer', 'answered by the client'], ['edited', 'changed by you'], ['open', 'still open']] as const)
    .map(([source, text]) => ({ source, text, count: lines.filter((line) => (BY_YOU.includes(line.source) ? 'edited' : line.source) === source).length }))
    .filter((origin) => origin.count > 0);

  return (
    <section id="brief" aria-labelledby="brief-title" className={isPage ? 'brief-page mx-auto w-full max-w-[64rem]' : 'flex flex-col lg:sticky lg:top-[5.25rem] lg:max-h-[calc(100dvh-6.25rem)]'}>
      <div className="flex items-start justify-between gap-4 print:hidden">
        <h2 id="brief-title" tabIndex={-1} className={`outline-none ${isPage ? 'headline-short' : 'text-2xl sm:text-3xl'}`}>{!isPage ? '3. The brief writes itself' : isReady ? '3. Your brief is ready' : '3. Your brief so far'}</h2>
        {isPage
          ? <button type="button" className="link-light mt-2 shrink-0 max-sm:hidden" onClick={() => onTurnTo('questions')}>Back to the questions</button>
          : <p className="shrink-0 pt-1 font-semibold max-lg:hidden">{openText}</p>}
      </div>
      <p className={`mt-2 print:hidden ${isPage ? 'text-xl text-mist' : ''}`}>
        {!isPage ? 'Click any line to change it. Open points say “To be confirmed”.'
          : isReady ? 'Click any line to change it. Then send it to the client with your price.'
            : `${critical > 0 ? `${critical} critical` : `${important} important`} ${(critical || important) === 1 ? 'answer is' : 'answers are'} still missing. Those lines say “To be confirmed”.`}
      </p>
      <div className={`flex flex-wrap items-center gap-2 print:hidden ${isPage ? 'mt-5' : 'mt-3'}`}>
        <CopyButton look="main" text={briefAsText(brief, open)}>Copy the brief</CopyButton>
        {isPage ? (
          <>
            <CopyButton text={briefAsMarkdown(brief, open)}>Copy as Markdown</CopyButton>
            <button type="button" className="button-plain" onClick={() => download(brief, briefAsMarkdown(brief, open))}>Download</button>
            <button type="button" className="button-plain" onClick={() => window.print()}>Print or save as PDF</button>
            <button type="button" className="link-light sm:hidden" onClick={() => onTurnTo('questions')}>Back to the questions</button>
          </>
        ) : <button type="button" className="button-plain" onClick={() => onTurnTo('brief')}>See the whole brief</button>}
      </div>

      <div ref={sheet} tabIndex={isPage ? undefined : 0} role="region" aria-label="The brief" className={`sheet sheet-moves relative ${isPage ? 'mt-7 px-5 py-6 sm:px-12 sm:py-10' : 'mt-4 px-4 py-5 sm:px-6 lg:min-h-0 lg:overflow-y-auto'}`}>
        <div className="flex items-start justify-between gap-x-8 gap-y-3 max-sm:flex-col-reverse">
          <GrowingTextBox className="brief-title" label="Title of the brief" value={changes.title ?? suggestedTitle(review)} maxLength={160} isPage={isPage} onChange={(title) => onChange((current) => ({ ...current, title: title.replace(/\s*\n\s*/g, ' ') }))} />
          {isPage && <p className={`brief-badge print:hidden ${isReady ? 'brief-badge-ready' : ''}`}>{isReady && <Tick />}{openText}</p>}
        </div>
        {isPage && (
          <ul className="mt-3 mb-7 flex flex-wrap gap-x-6 gap-y-2" aria-label="Where the lines come from">
            {origins.map((origin) => <li key={origin.source} className="flex items-center gap-2"><span className="brief-key" data-source={origin.source}>{origin.count}</span>{origin.text}</li>)}
          </ul>
        )}
        {brief.sections.map((section) => (
          <div key={section.id} className={isPage ? 'brief-part' : 'mt-4'}>
            <h3 className="font-bold text-soft">{section.heading}</h3>
            <ul className="mt-1">
              {section.lines.map((line) => {
                const answeredAt = line.questionId ? answeredOnLink(changes, line.questionId) : null;
                return (
                <li key={line.id} data-line={line.id} data-source={line.source} className="brief-line">
                  {line.source === 'answer' && <span key={line.value} aria-hidden="true" className="line-changed print:hidden" />}
                  <p className="brief-label">{line.label || 'Extra line'}</p>
                  <GrowingTextBox className="brief-value" label={`${line.label || 'Extra line'}, ${section.heading}`} value={line.value} autoFocus={line.source === 'added' && line.value === ''} isPage={isPage} onChange={(value) => editLine(line.id, line.source, value)} />
                  <p className={`brief-source ${SOURCE_NAMES[line.source].look}`}>{SOURCE_NAMES[line.source].name}{answeredAt && <> <LocalTime at={answeredAt} /></>}</p>
                  <p className="brief-tools print:hidden">
                    {line.source === 'edited' && <button type="button" className="button-text" onClick={() => undoEdit(line.id)} aria-label={`Undo the edit of ${line.label}`}>Undo edit</button>}
                    <button type="button" className="button-text" onClick={() => removeLine(line.id, line.source)} aria-label={`Remove ${line.label || 'this extra line'}`}>Remove</button>
                  </p>
                </li>
                );
              })}
            </ul>
            <button type="button" className="button-text brief-add mt-1 print:hidden" onClick={() => addLine(section.id)} aria-label={`Add a line to ${section.heading}`}>Add a line</button>
          </div>
        ))}

        {brief.checklist.length > 0 && (
          <div role="group" aria-labelledby={checklistId} className={isPage ? 'brief-part' : 'mt-6 rounded-lg bg-paper p-4'}>
            <h3 id={checklistId} className={`font-bold ${isPage ? 'text-soft' : 'mb-1'}`}>Deliverables checklist</h3>
            <ul>
              {brief.checklist.map((entry) => (
                <li key={entry.id}>
                  <label className="flex gap-3 py-1">
                    <input type="checkbox" checked={entry.isTicked} disabled={entry.isOpen} onChange={(event) => tick(entry.id, event.target.checked)} className="mt-1 size-5 shrink-0 accent-[#075a7a]" />
                    <span className={`[overflow-wrap:anywhere] ${entry.isOpen ? 'text-rose-deep' : entry.isTicked ? 'line-through' : ''}`}>{entry.text}</span>
                  </label>
                </li>
              ))}
            </ul>
          </div>
        )}
        {changes.removedLines.length > 0 && (
          <button type="button" className="button-text mt-4 print:hidden" onClick={() => onChange((current) => ({ ...current, removedLines: [] }))}>
            Bring back {changes.removedLines.length} removed {changes.removedLines.length === 1 ? 'line' : 'lines'}
          </button>
        )}
        {/* Only on paper, where both sides can sign what they agreed on. */}
        <div className="brief-sign hidden print:grid"><p>Client, name and date</p><p>Freelancer, name and date</p></div>
      </div>
    </section>
  );
}

const Tick = () => <svg aria-hidden="true" viewBox="0 0 24 24" className="size-6 shrink-0"><circle cx="12" cy="12" r="12" fill="#1f9d5f" /><path d="m6.8 12.4 3.6 3.5 6.9-7.6" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>;

interface GrowingTextBoxProps {
  className: string;
  label: string;
  value: string;
  maxLength?: number;
  autoFocus?: boolean;
  isPage: boolean;
  onChange: (value: string) => void;
}

/** A text box that is always as high as its text. Newer browsers do that by themselves, with one line in the styles. */
function GrowingTextBox({ className, label, value, maxLength = 1000, autoFocus = false, isPage, onChange }: GrowingTextBoxProps) {
  const box = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    if (!box.current) return;
    box.current.style.height = 'auto';
    box.current.style.height = `${box.current.scrollHeight + 2}px`;
  }, [value, isPage]);
  return <textarea ref={box} rows={1} aria-label={label} value={value} maxLength={maxLength} autoFocus={autoFocus} onChange={(event) => onChange(event.target.value)} className={className} />;
}

function download(brief: Brief, text: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text], { type: 'text/markdown;charset=utf-8' }));
  link.download = `${brief.title.replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 60) || 'brief'}.md`;
  link.click();
  URL.revokeObjectURL(link.href);
}
