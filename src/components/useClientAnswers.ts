import { useEffect, useRef, useState } from 'react';
import type { BriefChanges } from '@/lib/brief/changes';
import { type ClientAnswer, type ClientAnswers, newAnswers } from '@/lib/brief/clientLink';

const LOOK_EVERY_MS = 2_000;
const LOOK_LESS_OFTEN_AFTER_MS = 5 * 60_000;
const LOOK_SELDOM_MS = 10_000;
const REST_AFTER_MS = 30 * 60_000;
/** Several answers can arrive at once, for example after the laptop was asleep. They come in one by one, so each can be seen. */
const ONE_BY_ONE_MS = 650;

export interface ClientLinkState {
  hasOpened: boolean;
  problem: 'offline' | 'off' | null;
}

/** While there is a client link, this looks for new answers and hands them over. It rests in a hidden tab, and when nothing happens for long. */
export function useClientAnswers(changes: BriefChanges, onAnswer: (questionId: string, answer: ClientAnswer) => void): ClientLinkState {
  const linkId = changes.clientLink?.id;
  const [state, setState] = useState<ClientLinkState>({ hasOpened: false, problem: null });
  const latest = useRef({ changes, onAnswer });
  useEffect(() => { latest.current = { changes, onAnswer }; });

  useEffect(() => {
    if (!linkId) return undefined;
    setState({ hasOpened: false, problem: null });
    let isOver = false;
    let isLooking = false;
    let lastNews = Date.now();
    let timer: ReturnType<typeof setTimeout>;

    const look = async () => {
      if (isLooking || isOver) return;
      isLooking = true;
      clearTimeout(timer);
      try {
        const response = await fetch(`/api/links/${linkId}`, { cache: 'no-store' });
        if (response.status === 404) {
          isOver = true;
          setState((current) => ({ ...current, problem: 'off' }));
          return;
        }
        if (!response.ok) throw new Error('no answer');
        const { answers, hasOpened } = await response.json() as { answers: ClientAnswers; hasOpened: boolean };
        if (isOver) return;
        setState((current) => (current.hasOpened === hasOpened && current.problem === null ? current : { hasOpened, problem: null }));
        for (const [index, [questionId, answer]] of newAnswers(latest.current.changes, answers).entries()) {
          if (index > 0) await new Promise((done) => setTimeout(done, ONE_BY_ONE_MS));
          if (isOver) return;
          latest.current.onAnswer(questionId, answer);
          lastNews = Date.now();
        }
      } catch {
        if (!isOver) setState((current) => ({ ...current, problem: 'offline' }));
      } finally {
        isLooking = false;
      }
      const quietFor = Date.now() - lastNews;
      if (isOver || document.hidden || quietFor > REST_AFTER_MS) return;
      timer = setTimeout(look, quietFor > LOOK_LESS_OFTEN_AFTER_MS ? LOOK_SELDOM_MS : LOOK_EVERY_MS);
    };
    const lookAgain = () => {
      if (document.hidden) return;
      lastNews = Date.now();
      void look();
    };

    void look();
    document.addEventListener('visibilitychange', lookAgain);
    addEventListener('focus', lookAgain);
    addEventListener('online', lookAgain);
    return () => {
      isOver = true;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', lookAgain);
      removeEventListener('focus', lookAgain);
      removeEventListener('online', lookAgain);
    };
  }, [linkId]);

  return state;
}
