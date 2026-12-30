'use client';

import { useEffect, useState } from 'react';
import { encode } from 'uqr';
import type { BriefChanges } from '@/lib/brief/changes';
import { messageWithLink } from '@/lib/brief/clientLink';
import { CopyButton } from './CopyButton';
import { LocalTime } from './LocalTime';
import type { ClientLinkState } from './useClientAnswers';

interface ClientLinkPanelProps {
  link: NonNullable<BriefChanges['clientLink']>;
  answers: BriefChanges['clientAnswers'];
  state: ClientLinkState;
  /** Open questions that were not there yet when the link was made. */
  notAsked: number;
  isBusy: boolean;
  onMakeNew: () => void;
  onTurnOff: () => void;
}

/** The link in the freelancer's hands: send it, scan it, and watch the answers arrive. */
export function ClientLinkPanel({ link, answers, state, notAsked, isBusy, onMakeNew, onTurnOff }: ClientLinkPanelProps) {
  const [address, setAddress] = useState('');
  useEffect(() => setAddress(`${window.location.origin}/c/${link.id}`), [link.id]);
  const arrived = link.asked.filter((id) => answers[id]);
  const last = arrived.map((id) => answers[id]!.at).sort().at(-1);
  const total = link.asked.length;
  const isOff = state.problem === 'off';
  const headline = isOff ? 'This link no longer works' : arrived.length === total ? (total === 1 ? 'The answer is in' : `All ${total} answers are in`) : arrived.length > 0 ? `${arrived.length} of ${total} answers are in` : state.hasOpened ? 'The client is reading' : 'Waiting for the client';

  return (
    <div className="sheet mt-6 flex items-start justify-between gap-6 p-5 sm:p-6">
      <div className="min-w-0 flex-1">
        <div role="status">
          <h3 className="font-display flex items-center gap-3 text-xl"><span aria-hidden="true" className={`size-3 shrink-0 rounded-full ${isOff ? 'bg-rose-deep' : arrived.length === total ? 'bg-[#1f9d5f]' : 'client-pulse bg-amber'}`} />{headline}</h3>
          <p className="mt-2">
            {isOff ? 'It was turned off, or it is older than 30 days. The answers that arrived are safe in your brief.'
              : state.problem === 'offline' ? 'No connection right now. The answers appear as soon as you are back online.'
                : last ? <>The last one came <LocalTime at={last} />. Each answer goes straight into the brief.</>
                  : 'They tap the answers on their phone, with no app and no account. Each answer goes straight into the brief.'}
          </p>
        </div>
        {!isOff && (
          <p className="mt-4 flex flex-wrap items-center gap-2">
            <CopyButton look="main" text={messageWithLink(address, total)}>Copy a message with the link</CopyButton>
            <a href={address || undefined} target="_blank" rel="noopener" className="button-plain">Open it as the client</a>
          </p>
        )}
        <p className="mt-3 -ml-1 flex flex-wrap items-center gap-x-4">
          {(isOff || notAsked > 0) && <button type="button" className="button-text" onClick={onMakeNew} disabled={isBusy}>{isOff ? 'Make a new link' : `Make a new link with the ${notAsked === 1 ? 'new question' : `${notAsked} new questions`}`}</button>}
          <button type="button" className="button-text" onClick={onTurnOff}>{isOff ? 'Remove it from here' : 'Turn the link off'}</button>
        </p>
      </div>
      {address && !isOff && (
        <figure className="shrink-0 text-center max-sm:hidden">
          <QrCode text={address} />
          <figcaption className="mt-1 text-[0.9375rem] font-semibold">Scan with a phone</figcaption>
        </figure>
      )}
    </div>
  );
}

function QrCode({ text }: { text: string }) {
  const { data, size } = encode(text, { ecc: 'M', border: 1 });
  const squares = data.map((row, y) => row.map((isDark, x) => (isDark ? `M${x} ${y}h1v1h-1z` : '')).join('')).join('');
  return <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label="QR code with the client’s link" shapeRendering="crispEdges" className="size-36 xl:size-40"><path d={squares} fill="#0b1233" /></svg>;
}
