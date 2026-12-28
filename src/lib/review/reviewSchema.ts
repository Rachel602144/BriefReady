import { z } from 'zod';
import { findQuote } from './quotes';
import { PROJECT_TYPES, TOPIC_IDS, type Review } from './types';

const quoteSpan = z.object({ start: z.number().int().min(0), end: z.number().int().min(0), text: z.string().max(8000) });
const line = z.string().max(500);

/** Checks a review that comes back from a browser before it is stored. */
export const reviewSchema = z.object({
  request: z.string().min(1).max(8000),
  projectType: z.enum(PROJECT_TYPES),
  points: z.array(z.object({
    id: z.string().max(60), topic: z.enum(TOPIC_IDS), category: z.enum(['deliverables', 'features', 'constraints', 'dates', 'responsibilities']),
    status: z.enum(['confirmed', 'unclear', 'missing']), label: line, quotes: z.array(quoteSpan).max(30), reason: line,
    isExclusion: z.boolean(), foundBy: z.enum(['ai', 'rules', 'checklist']),
  })).max(150),
  questions: z.array(z.object({
    id: z.string().max(80), pointId: z.string().max(60).nullable(), priority: z.enum(['critical', 'important', 'optional']),
    question: z.string().max(1000), whyItMatters: line, choices: z.array(line).max(3),
  })).max(150),
  conflicts: z.array(z.object({ id: z.string().max(60), kind: z.enum(['contradiction', 'concern']), explanation: line, quotes: z.array(quoteSpan).min(2).max(4) })).max(10),
  blocked: z.array(z.object({ label: line, claimedQuote: line, reason: line })).max(60),
  instructionAttempts: z.array(quoteSpan).max(60),
  engine: z.object({
    mode: z.enum(['ai', 'rules']), model: z.string().max(100).nullable(), fallbackReason: line.nullable(),
    suggested: z.number().int(), accepted: z.number().int(), blocked: z.number().int(),
  }),
});

/** True only if every Confirmed point still carries words that are really in the message. */
export function evidenceHolds(review: Review): boolean {
  return review.points.every((point) => {
    if (point.status !== 'confirmed') return true;
    return point.quotes.length > 0 && point.quotes.every((quote) => review.request.slice(quote.start, quote.end) === quote.text && findQuote(review.request, quote.text));
  });
}
