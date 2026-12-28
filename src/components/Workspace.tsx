'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { type BriefChanges, changesSchema, NO_CHANGES } from '@/lib/brief/changes';
import { evidenceHolds, reviewSchema } from '@/lib/review/reviewSchema';
import type { Review } from '@/lib/review/types';
import { BriefSection } from './BriefSection';
import { MessagePanel } from './MessagePanel';
import { ProgressStrip } from './ProgressStrip';
import { QuestionsSection } from './QuestionsSection';
import { RequestForm } from './RequestForm';
import { ReviewSection } from './ReviewSection';
import { SavePanel, type SaveState } from './SavePanel';
import { VerdictBanner } from './VerdictBanner';

const BROWSER_KEY = 'briefready:last-review';
const SLOW_AFTER_MS = 9_000;
const SAVE_DELAY_MS = 800;
const OFFLINE = 'BriefReady could not be reached. Check your internet connection and try again.';

interface WorkspaceProps {
  canSave: boolean;
  saved: { id: string; review: Review; changes: BriefChanges } | null;
}

async function callApi<Result>(url: string, method: string, body?: unknown): Promise<Result> {
  let response: Response;
  try {
    response = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new Error(OFFLINE);
  }
  const data = (await response.json().catch(() => null)) as (Result & { error?: string }) | null;
  if (!response.ok || !data) throw new Error(data?.error ?? 'Something went wrong on our side. Try again in a minute.');
  return data;
}

/** Keeps the last review in this browser, so a refresh does not lose work. Private windows may refuse, which is fine. */
const browserCopy = {
  read(): { review: Review; changes: BriefChanges } | null {
    try {
      const stored = JSON.parse(localStorage.getItem(BROWSER_KEY) ?? 'null') as { review?: unknown; changes?: unknown } | null;
      const review = reviewSchema.safeParse(stored?.review);
      const changes = changesSchema.safeParse(stored?.changes);
      return review.success && changes.success && evidenceHolds(review.data) ? { review: review.data, changes: changes.data } : null;
    } catch {
      return null;
    }
  },
  write(review: Review, changes: BriefChanges) {
    try { localStorage.setItem(BROWSER_KEY, JSON.stringify({ review, changes })); } catch { /* storage is full or switched off */ }
  },
  clear() {
    try { localStorage.removeItem(BROWSER_KEY); } catch { /* nothing to clear */ }
  },
};

const scrollToElement = (element: Element | null | undefined, block: ScrollLogicalPosition) => element?.scrollIntoView({ block });

export function Workspace({ canSave, saved }: WorkspaceProps) {
  const [message, setMessage] = useState(saved?.review.request ?? '');
  const [review, setReview] = useState<Review | null>(saved?.review ?? null);
  const [changes, setChanges] = useState<BriefChanges>(saved?.changes ?? NO_CHANGES);
  const [isReading, setIsReading] = useState(false);
  const [isSlow, setIsSlow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activePointId, setActivePointId] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<SaveState>(saved ? { kind: 'saved', id: saved.id } : { kind: 'not_saved' });
  const [briefId, setBriefId] = useState<string | null>(saved?.id ?? null);
  const [origin, setOrigin] = useState('');
  const hasUnsavedChanges = useRef(false);
  const shouldShowVerdict = useRef(false);

  useEffect(() => {
    setOrigin(window.location.origin);
    if (saved) return;
    const kept = browserCopy.read();
    if (kept) {
      setReview(kept.review);
      setChanges(kept.changes);
      setMessage(kept.review.request);
    }
  }, [saved]);

  // Runs after the new review is on the page. Doing this straight after setReview was too early on some loads.
  useEffect(() => {
    if (!review || !shouldShowVerdict.current) return;
    shouldShowVerdict.current = false;
    window.scrollTo({ top: 0 });
    document.getElementById('verdict')?.focus({ preventScroll: true });
  }, [review]);

  const updateChanges = useCallback((update: (current: BriefChanges) => BriefChanges) => {
    hasUnsavedChanges.current = true;
    setChanges(update);
  }, []);

  useEffect(() => {
    if (!review) return undefined;
    if (!briefId) {
      browserCopy.write(review, changes);
      return undefined;
    }
    if (!hasUnsavedChanges.current) return undefined;
    setSaveState({ kind: 'saving' });
    const timer = setTimeout(() => {
      callApi(`/api/briefs/${briefId}`, 'PUT', changes)
        .then(() => { hasUnsavedChanges.current = false; setSaveState({ kind: 'saved', id: briefId }); })
        .catch((problem: Error) => setSaveState({ kind: 'failed', message: `${problem.message} Your last changes are only on this page.`, id: briefId }));
    }, SAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [review, changes, briefId]);

  const startReview = async (text: string) => {
    if (!text.trim()) {
      setError('Paste the client’s message first, or pick one of our examples.');
      return;
    }
    setError(null);
    setIsReading(true);
    setIsSlow(false);
    const slowTimer = setTimeout(() => setIsSlow(true), SLOW_AFTER_MS);
    try {
      const result = await callApi<Review>('/api/review', 'POST', { message: text });
      setReview(result);
      setChanges(NO_CHANGES);
      setActivePointId(null);
      setBriefId(null);
      setSaveState({ kind: 'not_saved' });
      hasUnsavedChanges.current = false;
      shouldShowVerdict.current = true;
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : OFFLINE);
    } finally {
      clearTimeout(slowTimer);
      setIsReading(false);
    }
  };

  const startOver = () => {
    if (saved) {
      window.location.assign('/');
      return;
    }
    browserCopy.clear();
    setReview(null);
    setChanges(NO_CHANGES);
    setMessage('');
    setBriefId(null);
    setSaveState({ kind: 'not_saved' });
    window.scrollTo({ top: 0 });
  };

  const save = async () => {
    if (!review) return;
    setSaveState({ kind: 'saving' });
    try {
      const { id } = await callApi<{ id: string }>('/api/briefs', 'POST', { review, changes });
      hasUnsavedChanges.current = false;
      setBriefId(id);
      setSaveState({ kind: 'saved', id });
    } catch (problem) {
      setSaveState({ kind: 'failed', message: problem instanceof Error ? problem.message : OFFLINE, id: null });
    }
  };

  const deleteSaved = async () => {
    if (!briefId) return;
    try {
      await callApi(`/api/briefs/${briefId}`, 'DELETE');
      browserCopy.clear();
      window.location.assign('/');
    } catch (problem) {
      setSaveState({ kind: 'failed', message: problem instanceof Error ? problem.message : OFFLINE, id: briefId });
    }
  };

  if (!review) {
    return <RequestForm message={message} isReading={isReading} isSlow={isSlow} error={error} onMessageChange={(text) => { setMessage(text); setError(null); }} onSubmit={() => void startReview(message)} />;
  }

  const showPoint = (pointId: string) => {
    setActivePointId(pointId);
    scrollToElement(document.getElementById(`point-${pointId}`), 'center');
  };
  const showQuote = (pointId: string) => {
    setActivePointId(pointId);
    scrollToElement(document.querySelector(`[data-mark="${CSS.escape(pointId)}"]`), 'center');
  };
  const correct = (pointId: string, correction: 'confirmed' | 'unclear' | 'removed' | null) => updateChanges((current) => {
    const { [pointId]: _previous, ...corrections } = current.corrections;
    return { ...current, corrections: correction ? { ...corrections, [pointId]: correction } : corrections };
  });
  const answer = (questionId: string, text: string | null) => updateChanges((current) => {
    const { [questionId]: _previous, ...answers } = current.answers;
    return { ...current, answers: text ? { ...answers, [questionId]: text } : answers };
  });

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:grid lg:grid-cols-[minmax(20rem,26rem)_minmax(0,1fr)] lg:gap-8 lg:py-8">
      <aside aria-label="The client’s message" className="lg:sticky lg:top-6 lg:h-[calc(100dvh-3rem)] lg:self-start">
        <div className="flex flex-col gap-3 lg:h-full">
          <div className="min-h-0 lg:flex-initial">
            <MessagePanel review={review} activePointId={activePointId} isReading={isReading} onSelectPoint={showPoint} onRetryWithAi={() => void startReview(review.request)} />
          </div>
          <div className="shrink-0 max-lg:hidden"><ProgressStrip review={review} changes={changes} /></div>
          <button type="button" onClick={startOver} className="button-plain shrink-0">Review another message</button>
          {error && <p role="alert" className="rounded-lg bg-rose-wash px-4 py-3 font-semibold text-rose-deep">{error}</p>}
        </div>
      </aside>

      <div className="mt-6 space-y-10 lg:mt-0">
        <div>
          <VerdictBanner review={review} changes={changes} />
          <nav aria-label="Steps" className="mt-4 flex flex-wrap gap-x-6 gap-y-1 font-semibold">
            <a href="#review" className="py-2 underline underline-offset-4">1. Check the review</a>
            <a href="#questions" className="py-2 underline underline-offset-4">2. Ask the client</a>
            <a href="#brief" className="py-2 underline underline-offset-4">3. Edit and copy the brief</a>
          </nav>
        </div>
        <ReviewSection review={review} changes={changes} activePointId={activePointId} onShowQuote={showQuote} onCorrect={correct} />
        <QuestionsSection review={review} changes={changes} onAnswer={answer} />
        <BriefSection review={review} changes={changes} onChange={updateChanges} />
        <div className="sticky bottom-0 z-10 -mx-4 sm:-mx-6 lg:hidden"><ProgressStrip review={review} changes={changes} /></div>
        {canSave && <SavePanel state={saveState} link={briefId && origin ? `${origin}/b/${briefId}` : null} onSave={() => void save()} onDelete={deleteSaved} />}
      </div>
    </div>
  );
}
