import { findInstructionAttempts } from './instructionGuard';
import { checkAll, reviewRequest } from './reviewRequest';
import type { PointStatus, SuggestedPoint, TopicId } from './types';

/** The message that "How it works" follows from the first word to the finished brief. */
export const MESSAGE = 'I need a modern website for my bakery. 5 pages. Need it quickly. We don’t want online orders. Budget is 2 lakh.';

const claim = (topic: TopicId, label: string, quote: string): SuggestedPoint => ({ topic, label, quote, isVague: false, isExclusion: false, reason: '' });

/**
 * What a careless AI could hand in. We wrote these seven ourselves and made some of them lies, and the page says so.
 * Everything that happens to them afterwards is the real check. No result is written down here.
 */
export const CLAIMS: SuggestedPoint[] = [
  claim('deliverable', 'Bakery website', 'website for my bakery'),
  claim('scope_size', 'Page count', '5 pages'),
  claim('budget', 'Budget', 'Budget is 2 lakh'),
  claim('feature', 'Home delivery', 'home delivery across the city'),
  claim('look', 'Look and style', 'modern'),
  claim('launch_date', 'Launch in 7 days', 'Need it quickly'),
  claim('feature', 'Online orders', 'online orders'),
];

export const review = reviewRequest(MESSAGE, { model: 'example', result: { projectType: 'website', points: CLAIMS, questions: [], conflicts: [] } });

/** One slip of paper in the story. */
export interface Slip {
  id: string;
  label: string;
  /** The words in the message that prove it, and where they start. Null when there are none. */
  quote: { text: string; start: number } | null;
  claimedQuote: string | null;
  status: PointStatus | 'blocked';
  /** Why it was blocked. */
  reason: string;
  foundBy: 'ai' | 'rules' | 'checklist';
}

const fromTheAi = CLAIMS.map((one): Slip => {
  const refused = review.blocked.find((blocked) => blocked.claimedQuote === one.quote);
  const point = review.points.find((candidate) => candidate.foundBy === 'ai' && candidate.topic === one.topic);
  const isRefused = refused !== undefined || point === undefined;
  return { id: one.quote, label: one.label, quote: isRefused ? null : point.quotes[0]!, claimedQuote: one.quote, status: isRefused ? 'blocked' : point.status, reason: refused?.reason ?? '', foundBy: 'ai' };
});
const fromTheRest = review.points.filter((point) => point.foundBy !== 'ai').map((point): Slip => (
  { id: point.id, label: point.label, quote: point.quotes[0] ?? null, claimedQuote: null, status: point.status, reason: '', foundBy: point.foundBy }
));

export const SLIPS: Slip[] = [...fromTheAi, ...fromTheRest];
export const LIES = SLIPS.filter((slip) => slip.status === 'blocked');

/** How long the real check needs for all seven claims, in milliseconds, on this device. */
export function timeTheCheck(): number {
  const rounds = 40;
  const ignored = findInstructionAttempts(MESSAGE);
  const start = performance.now();
  for (let round = 0; round < rounds; round++) checkAll(MESSAGE, CLAIMS, 'ai', ignored);
  return (performance.now() - start) / rounds;
}
