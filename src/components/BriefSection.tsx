'use client';

import { useId, useLayoutEffect, useRef } from 'react';
import { type Brief, buildBrief, type LineSource, openQuestions, suggestedTitle } from '@/lib/brief/buildBrief';
import type { BriefChanges, BriefSectionId } from '@/lib/brief/changes';
import { briefAsMarkdown, briefAsText } from '@/lib/brief/exportBrief';
import type { Review } from '@/lib/review/types';
import { CopyButton } from './CopyButton';

const SOURCE_NAMES: Record<LineSource, { name: string; look: string }> = {
  quote: { name: 'Client’s words', look: 'text-sky-deep' },
  answer: { name: 'Client’s answer', look: 'text-leaf-deep' },
  open: { name: 'Still open', look: 'text-rose-deep' },
  corrected: { name: 'Marked clear by you', look: 'text-soft' },
  edited: { name: 'Edited by you', look: 'text-soft' },
  added: { name: 'Added by you', look: 'text-soft' },
};

interface BriefSectionProps {
  review: Review;
  changes: BriefChanges;
  onChange: (update: (changes: BriefChanges) => BriefChanges) => void;
}

export function BriefSection({ review, changes, onChange }: BriefSectionProps) {
  const brief = buildBrief(review, changes);
  const open = openQuestions(review, changes);
  const titleId = useId();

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

  return (
    <section id="brief" aria-labelledby="brief-title">
      <h2 id="brief-title" className="text-xl sm:text-2xl">3. Edit and copy the brief</h2>
      <p className="mt-2">Click any line to change it. Anything the client hasn’t settled says “To be confirmed”.</p>
      <div className="mt-4 flex flex-wrap gap-3">
        <CopyButton look="main" text={briefAsText(brief, open)}>Copy the brief</CopyButton>
        <CopyButton text={briefAsMarkdown(brief, open)}>Copy as Markdown</CopyButton>
        <button type="button" className="button-plain" onClick={() => download(brief, briefAsMarkdown(brief, open))}>Download</button>
      </div>

      <div className="mt-5 rounded-xl border border-line bg-white px-4 py-6 shadow-[0_1px_0_#b9c4e2] sm:px-8 sm:py-8">
        <label htmlFor={titleId} className="sr-only">Title of the brief</label>
        <input
          id={titleId} value={changes.title ?? suggestedTitle(review)} maxLength={160} onChange={(event) => onChange((current) => ({ ...current, title: event.target.value }))}
          className="font-display -mx-2 w-[calc(100%+1rem)] rounded border border-transparent px-2 py-1 text-xl hover:border-line sm:text-2xl"
        />
        {brief.sections.map((section) => (
          <div key={section.id} className="mt-6">
            <h3 className="text-lg font-bold">{section.heading}</h3>
            <ul className="mt-1">
              {section.lines.map((line) => (
                <li key={line.id} data-line={line.id} data-source={line.source} className="grid gap-x-4 border-b border-line py-2 md:grid-cols-[minmax(0,11.5rem)_minmax(0,1fr)_auto]">
                  <p className="pt-1.5 font-semibold">{line.label || 'Extra line'}</p>
                  <div>
                    <GrowingTextBox label={`${line.label || 'Extra line'}, ${section.heading}`} value={line.value} autoFocus={line.source === 'added' && line.value === ''} onChange={(value) => editLine(line.id, line.source, value)} />
                    <p className={`px-2 text-[0.9375rem] ${SOURCE_NAMES[line.source].look}`}>{SOURCE_NAMES[line.source].name}</p>
                  </div>
                  <p className="flex gap-3 md:pt-1">
                    {line.source === 'edited' && <button type="button" className="button-text" onClick={() => undoEdit(line.id)} aria-label={`Undo the edit of ${line.label}`}>Undo edit</button>}
                    <button type="button" className="button-text" onClick={() => removeLine(line.id, line.source)} aria-label={`Remove ${line.label || 'this extra line'}`}>Remove</button>
                  </p>
                </li>
              ))}
            </ul>
            <button type="button" className="button-text mt-1" onClick={() => addLine(section.id)} aria-label={`Add a line to ${section.heading}`}>Add a line</button>
          </div>
        ))}

        {brief.checklist.length > 0 && (
          <fieldset className="mt-8 rounded-lg bg-paper p-4 sm:p-5">
            <legend className="float-left mb-2 w-full text-lg font-bold">Deliverables checklist</legend>
            <ul className="clear-both">
              {brief.checklist.map((entry) => (
                <li key={entry.id}>
                  <label className="flex gap-3 py-1.5">
                    <input type="checkbox" checked={entry.isTicked} disabled={entry.isOpen} onChange={(event) => tick(entry.id, event.target.checked)} className="mt-1 size-5 shrink-0 accent-[#075a7a]" />
                    <span className={`[overflow-wrap:anywhere] ${entry.isOpen ? 'text-rose-deep' : entry.isTicked ? 'line-through' : ''}`}>{entry.text}</span>
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>
        )}
        {changes.removedLines.length > 0 && (
          <button type="button" className="button-text mt-4" onClick={() => onChange((current) => ({ ...current, removedLines: [] }))}>
            Bring back {changes.removedLines.length} removed {changes.removedLines.length === 1 ? 'line' : 'lines'}
          </button>
        )}
      </div>
    </section>
  );
}

function GrowingTextBox({ label, value, autoFocus, onChange }: { label: string; value: string; autoFocus: boolean; onChange: (value: string) => void }) {
  const box = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    if (!box.current) return;
    box.current.style.height = 'auto';
    box.current.style.height = `${box.current.scrollHeight + 2}px`;
  }, [value]);
  return (
    <textarea
      ref={box} rows={1} aria-label={label} value={value} maxLength={1000} autoFocus={autoFocus} onChange={(event) => onChange(event.target.value)}
      className="block w-full resize-none overflow-hidden rounded border border-transparent bg-transparent px-2 py-1.5 [overflow-wrap:anywhere] hover:border-line focus:border-[#8f9cc4] focus:bg-white"
    />
  );
}

function download(brief: Brief, text: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text], { type: 'text/markdown;charset=utf-8' }));
  link.download = `${brief.title.replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 60) || 'brief'}.md`;
  link.click();
  URL.revokeObjectURL(link.href);
}
