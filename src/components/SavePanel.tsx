'use client';

import { useState } from 'react';
import { CopyButton } from './CopyButton';

export type SaveState = { kind: 'not_saved' } | { kind: 'saving' } | { kind: 'saved'; id: string } | { kind: 'failed'; message: string; id: string | null };

interface SavePanelProps {
  state: SaveState;
  link: string | null;
  onSave: () => void;
  onDelete: () => Promise<void>;
}

export function SavePanel({ state, link, onSave, onDelete }: SavePanelProps) {
  const [isAsking, setIsAsking] = useState(false);
  return (
    <section aria-labelledby="save-title" className="rounded-xl border border-line bg-white p-5 sm:p-6">
      <h2 id="save-title" className="text-lg sm:text-xl">Keep this brief</h2>
      {link ? (
        <>
          <p className="mt-2">Your changes are saved at this private link. Anyone who has the link can read and edit the brief.</p>
          <p className="mt-3 rounded-lg bg-paper px-3 py-2 [overflow-wrap:anywhere]">{link}</p>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <CopyButton text={link}>Copy the link</CopyButton>
            {isAsking ? (
              <>
                <span className="font-semibold">Delete it for good?</span>
                <button type="button" className="button-plain" onClick={() => { setIsAsking(false); void onDelete(); }}>Yes, delete</button>
                <button type="button" className="button-text" onClick={() => setIsAsking(false)}>Keep it</button>
              </>
            ) : <button type="button" className="button-text" onClick={() => setIsAsking(true)}>Delete this brief</button>}
          </div>
        </>
      ) : (
        <>
          <p className="mt-2">Get a private link to open this brief again on any device. It is deleted after 90 days without changes, or whenever you delete it.</p>
          <button type="button" className="button-plain mt-3" onClick={onSave} disabled={state.kind === 'saving'}>{state.kind === 'saving' ? 'Saving' : 'Save and get a link'}</button>
        </>
      )}
      <p role="status" className="mt-2 text-[0.9375rem] text-soft">
        {state.kind === 'failed' ? <span className="font-semibold text-rose-deep">{state.message}</span> : link && (state.kind === 'saving' ? 'Saving your changes' : 'All changes saved')}
      </p>
    </section>
  );
}
