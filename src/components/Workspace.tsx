'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { openQuestions } from '@/lib/brief/buildBrief';
import { type BriefChanges, changesSchema, NO_CHANGES } from '@/lib/brief/changes';
import { type ClientAnswer, questionsForClient, takeAnswer, withLink } from '@/lib/brief/clientLink';
import { evidenceHolds, reviewSchema } from '@/lib/review/reviewSchema';
import type { Review } from '@/lib/review/types';
import { sky } from '@/lib/sky/engine';
import { BriefSection } from './BriefSection';
import { ClientLinkPanel } from './ClientLinkPanel';
import { MessageBand } from './MessageBand';
import { ProgressStrip } from './ProgressStrip';
import { QuestionStage } from './QuestionStage';
import { RequestForm } from './RequestForm';
import { ReviewSection } from './ReviewSection';
import { SavePanel, type SaveState } from './SavePanel';
import { StepBar } from './StepBar';
import { useClientAnswers } from './useClientAnswers';

const BROWSER_KEY = 'briefready:last-review';
const DRAFT_KEY = 'briefready:draft';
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

/** The message being typed or read, so a refresh in the middle does not lose it. */
const draft = {
  read(): string {
    try { return localStorage.getItem(DRAFT_KEY) ?? ''; } catch { return ''; }
  },
  write(text: string) {
    try { if (text) localStorage.setItem(DRAFT_KEY, text); else localStorage.removeItem(DRAFT_KEY); } catch { /* storage is full or switched off */ }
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
  const [isBriefPage, setIsBriefPage] = useState(false);
  const [isMakingLink, setIsMakingLink] = useState(false);
  const [linkProblem, setLinkProblem] = useState<string | null>(null);
  const hasUnsavedChanges = useRef(false);
  const shouldShowVerdict = useRef(false);
  const shouldShowForm = useRef(false);

  useEffect(() => {
    setOrigin(window.location.origin);
    if (saved) return;
    // "Review a message" always leads to the empty box, also when an earlier review is kept in this browser.
    const kept = window.location.hash === '#paste' ? null : browserCopy.read();
    if (kept) {
      setReview(kept.review);
      setChanges(kept.changes);
      setMessage(kept.review.request);
    } else setMessage(draft.read());
  }, [saved]);

  // Runs after the new review is on the page. Doing this straight after setReview was too early on some loads.
  useEffect(() => {
    if (!review || !shouldShowVerdict.current) return;
    shouldShowVerdict.current = false;
    window.scrollTo({ top: 0 });
    document.getElementById('verdict')?.focus({ preventScroll: true });
  }, [review]);

  const hasReview = review !== null;
  useEffect(() => {
    if (!hasReview) {
      if (shouldShowForm.current) document.getElementById('paste')?.scrollIntoView();
      shouldShowForm.current = false;
      return undefined;
    }
    document.documentElement.dataset.review = 'on';
    return () => { delete document.documentElement.dataset.review; };
  }, [hasReview]);

  /** Steps 2 and 3 share one place: the questions beside a small live brief, or the brief as a full page. The sheet grows from one into the other. */
  const turnTo = useCallback((step: 'questions' | 'brief') => {
    const turn = (behavior: ScrollBehavior) => {
      flushSync(() => setIsBriefPage(step === 'brief'));
      document.getElementById(step)?.scrollIntoView({ behavior });
      document.getElementById(`${step}-title`)?.focus({ preventScroll: true });
    };
    const isTurning = isBriefPage !== (step === 'brief');
    if (!isTurning || !document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      turn('auto');
      return;
    }
    sky.rush(0.8);
    const transition = document.startViewTransition(() => turn('instant'));
    // The browser may skip the movement, for example in a tab that is not in front. The page has changed all the same.
    for (const promise of [transition.ready, transition.finished]) promise.catch(() => undefined);
  }, [isBriefPage]);

  // Paper always gets the full page, wherever printing was started.
  useEffect(() => {
    if (isBriefPage) return undefined;
    const open = () => { flushSync(() => setIsBriefPage(true)); };
    addEventListener('beforeprint', open);
    return () => removeEventListener('beforeprint', open);
  }, [isBriefPage]);

  const updateChanges = useCallback((update: (current: BriefChanges) => BriefChanges) => {
    hasUnsavedChanges.current = true;
    setChanges(update);
  }, []);

  const takeFromClient = useCallback((questionId: string, clientAnswer: ClientAnswer) => {
    sky.rush(0.6);
    updateChanges((current) => takeAnswer(current, questionId, clientAnswer));
  }, [updateChanges]);
  const linkState = useClientAnswers(changes, takeFromClient);

  useEffect(() => {
    if (!review) return undefined;
    if (!saved) browserCopy.write(review, changes);
    if (!briefId || !hasUnsavedChanges.current) return undefined;
    setSaveState({ kind: 'saving' });
    const timer = setTimeout(() => {
      callApi(`/api/briefs/${briefId}`, 'PUT', changes)
        .then(() => { hasUnsavedChanges.current = false; setSaveState({ kind: 'saved', id: briefId }); })
        .catch((problem: Error) => setSaveState({ kind: 'failed', message: `${problem.message} Your last changes are only on this page.`, id: briefId }));
    }, SAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [review, changes, briefId, saved]);

  /** The page has a new review now, so it no longer belongs to the address of a saved brief. */
  const leaveSavedBrief = () => {
    setBriefId(null);
    setSaveState({ kind: 'not_saved' });
    setLinkProblem(null);
    if (window.location.pathname !== '/') window.history.replaceState(null, '', '/');
  };

  const startReview = async (text: string) => {
    if (!text.trim()) {
      setError('Paste the client’s message first, or pick one of our examples.');
      return;
    }
    draft.write(text);
    setError(null);
    setIsReading(true);
    setIsSlow(false);
    const slowTimer = setTimeout(() => setIsSlow(true), SLOW_AFTER_MS);
    try {
      const result = await callApi<Review>('/api/review', 'POST', { message: text });
      draft.write('');
      setReview(result);
      setChanges(NO_CHANGES);
      setIsBriefPage(false);
      setActivePointId(null);
      leaveSavedBrief();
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
    draft.write('');
    shouldShowForm.current = true;
    setIsBriefPage(false);
    setReview(null);
    setChanges(NO_CHANGES);
    setMessage('');
    leaveSavedBrief();
  };

  const save = async (toSave: BriefChanges) => {
    if (!review) return;
    setSaveState({ kind: 'saving' });
    hasUnsavedChanges.current = false; // whatever changes from now on is saved right after
    try {
      const { id } = await callApi<{ id: string }>('/api/briefs', 'POST', { review, changes: toSave });
      setBriefId(id);
      setSaveState({ kind: 'saved', id });
      // So a refresh opens the saved brief, with everything that arrived in the meantime.
      window.history.replaceState(null, '', `/b/${id}`);
    } catch (problem) {
      hasUnsavedChanges.current = true;
      setSaveState({ kind: 'failed', message: problem instanceof Error ? problem.message : OFFLINE, id: null });
    }
  };

  const makeLink = async () => {
    if (!review || isMakingLink) return;
    setIsMakingLink(true);
    setLinkProblem(null);
    const asked = openQuestions(review, changes);
    const old = changes.clientLink;
    try {
      const link = await callApi<{ id: string; ownerKey: string }>('/api/links', 'POST', { request: review.request, questions: questionsForClient(asked) });
      if (old) callApi(`/api/links/${old.id}`, 'DELETE', { ownerKey: old.ownerKey }).catch(() => undefined);
      const add = (current: BriefChanges) => withLink(current, link, asked.map((question) => question.id));
      updateChanges(add);
      // The client may answer hours from now, so the brief gets a safe place as well.
      if (!briefId) await save(add(changes));
    } catch (problem) {
      setLinkProblem(problem instanceof Error ? problem.message : OFFLINE);
    } finally {
      setIsMakingLink(false);
    }
  };

  const turnLinkOff = async () => {
    const link = changes.clientLink;
    if (!link) return;
    setLinkProblem(null);
    try {
      if (linkState.problem !== 'off') await callApi(`/api/links/${link.id}`, 'DELETE', { ownerKey: link.ownerKey });
      updateChanges((current) => ({ ...current, clientLink: null }));
    } catch (problem) {
      setLinkProblem(problem instanceof Error ? problem.message : OFFLINE);
    }
  };

  const deleteSaved = async () => {
    if (!briefId) return;
    try {
      if (changes.clientLink) await callApi(`/api/links/${changes.clientLink.id}`, 'DELETE', { ownerKey: changes.clientLink.ownerKey }).catch(() => undefined);
      await callApi(`/api/briefs/${briefId}`, 'DELETE');
      browserCopy.clear();
      window.location.assign('/');
    } catch (problem) {
      setSaveState({ kind: 'failed', message: problem instanceof Error ? problem.message : OFFLINE, id: briefId });
    }
  };

  if (!review) {
    return <RequestForm message={message} isReading={isReading} isSlow={isSlow} error={error} onMessageChange={(text) => { setMessage(text); draft.write(text); setError(null); }} onSubmit={() => void startReview(message)} onSample={(text) => { setMessage(text); void startReview(text); }} />;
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

  const { clientLink } = changes;
  const linkPanel = clientLink && (
    <ClientLinkPanel
      link={clientLink} answers={changes.clientAnswers} state={linkState} isBusy={isMakingLink}
      notAsked={openQuestions(review, changes).filter((question) => !clientLink.asked.includes(question.id)).length}
      onMakeNew={() => void makeLink()} onTurnOff={() => void turnLinkOff()}
    />
  );

  return (
    <>
      <StepBar review={review} changes={changes} isBriefPage={isBriefPage} onTurnTo={turnTo} />
      <MessageBand review={review} changes={changes} activePointId={activePointId} isReading={isReading} onSelectPoint={showPoint} onRetryWithAi={() => void startReview(review.request)} onStartOver={startOver} onTurnTo={turnTo} />
      <div className="wide py-8 lg:py-10">
        {error && <p role="alert" className="mb-6 rounded-lg bg-rose-wash px-4 py-3 font-semibold text-rose-deep">{error}</p>}
        <ReviewSection review={review} changes={changes} activePointId={activePointId} onShowQuote={showQuote} onCorrect={correct} onTurnTo={turnTo} />
        <div className={`mt-20 ${isBriefPage ? 'min-h-dvh' : 'grid gap-x-12 gap-y-12 lg:min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]'}`}>
          <QuestionStage
            review={review} changes={changes} isHidden={isBriefPage} onAnswer={answer} onTurnTo={turnTo}
            link={canSave ? { isBusy: isMakingLink, problem: linkProblem, onMake: () => void makeLink(), panel: linkPanel } : null}
          />
          <BriefSection review={review} changes={changes} onChange={updateChanges} isPage={isBriefPage} onTurnTo={turnTo} />
        </div>
        {canSave && <div className={`mt-12 ${isBriefPage ? 'mx-auto max-w-[64rem]' : ''}`}><SavePanel state={saveState} link={briefId && origin ? `${origin}/b/${briefId}` : null} onSave={() => void save(changes)} onDelete={deleteSaved} /></div>}
      </div>
      <div className="sticky bottom-0 z-10 lg:hidden"><ProgressStrip review={review} changes={changes} isBriefPage={isBriefPage} onTurnTo={turnTo} /></div>
    </>
  );
}
