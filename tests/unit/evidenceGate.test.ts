import { describe, expect, it } from 'vitest';
import { checkSuggestion } from '@/lib/review/evidenceGate';
import { reviewRequest } from '@/lib/review/reviewRequest';
import { PROJECT_TYPES, TOPIC_IDS, type SuggestedPoint } from '@/lib/review/types';
import { inventedConfirmedPoints } from '../requests/checkReview';
import { TEST_REQUESTS } from '../requests/testRequests';

const message = 'I need a modern website for my bakery. 5 pages. Need it quickly. We don’t want online orders. Around 20 photos.';
const suggest = (overrides: Partial<SuggestedPoint>): SuggestedPoint => ({ topic: 'feature', label: 'Something', quote: '', isVague: false, isExclusion: false, reason: '', ...overrides });
const check = (overrides: Partial<SuggestedPoint>) => {
  const result = checkSuggestion(message, suggest(overrides), 'ai');
  return 'blocked' in result ? `blocked: ${result.blocked.reason}` : `${result.accepted.status}: ${result.accepted.quotes[0]!.text}`;
};

describe('no quote, no Confirmed', () => {
  it('confirms a point only with the client’s words', () => {
    expect(check({ topic: 'scope_size', label: 'Page count', quote: '5 pages' })).toBe('confirmed: 5 pages');
  });
  it('blocks a point with no quote or an invented quote', () => {
    expect(check({ label: 'Home delivery', quote: '' })).toMatch(/^blocked/);
    expect(check({ label: 'Home delivery', quote: 'deliver to homes in the city' })).toBe('blocked: The client never wrote these words.');
  });
  it('blocks a number that is not in the quote', () => {
    expect(check({ topic: 'launch_date', label: 'Launch in 7 days', quote: 'Need it quickly' })).toMatch(/number 7/);
  });
  it('never confirms a vague word, even if the AI says it is clear', () => {
    expect(check({ topic: 'look', label: 'Modern design', quote: 'modern' })).toBe('unclear: modern');
    expect(check({ topic: 'launch_date', label: 'Fast launch', quote: 'Need it quickly' })).toBe('unclear: Need it quickly');
  });
  it('cuts the vague word off when the rest is a solid fact', () => {
    expect(check({ topic: 'project_type', label: 'Website', quote: 'modern website for my bakery' })).toBe('confirmed: website for my bakery');
  });
  it('blocks something the client said they do not want', () => {
    expect(check({ label: 'Online ordering', quote: 'online orders' })).toBe('blocked: The client said they do not want this.');
  });
  it('keeps the "don’t" visible when it confirms an exclusion', () => {
    expect(check({ topic: 'constraint', label: 'Not wanted: online orders', quote: 'online orders', isExclusion: true })).toBe('confirmed: We don’t want online orders');
    expect(check({ topic: 'constraint', label: 'Not wanted: website', quote: 'website', isExclusion: true })).toMatch(/^blocked/);
  });
  it('asks for a real date, amount or number', () => {
    expect(checkSuggestion('Launch next month. Budget is flexible.', suggest({ topic: 'launch_date', quote: 'next month' }), 'ai')).toMatchObject({ accepted: { status: 'unclear' } });
    expect(checkSuggestion('Launch on 03/04', suggest({ topic: 'launch_date', quote: '03/04' }), 'ai')).toMatchObject({ accepted: { status: 'unclear' } });
    expect(checkSuggestion('about 5 pages', suggest({ topic: 'scope_size', quote: '5 pages' }), 'ai')).toMatchObject({ accepted: { status: 'unclear' } });
  });
});

/** A small repeatable random generator, so a failure can be reproduced. */
function seededRandom(seed: number) {
  let state = seed;
  return () => {
    state = (state * 48271) % 2147483647;
    return state / 2147483647;
  };
}

describe('an AI that lies', () => {
  it('cannot get one invented point confirmed in 3,000 random attempts', () => {
    const random = seededRandom(20261229);
    const pick = <Item,>(items: readonly Item[]) => items[Math.floor(random() * items.length)]!;
    const lies = ['free hosting for life', '12 pages', 'launch on 1 January', 'budget of ₹5,00,000', 'user accounts', 'dark theme', '', '   ', '"', 'website website'];
    const labels = ['Page count', '12 pages', 'Launch in 3 days', 'Online ordering', 'Budget ₹99,000', 'Look', 'Blog'];
    for (let attempt = 0; attempt < 3000; attempt++) {
      const request = pick(TEST_REQUESTS).message;
      const words = request.split(/\s+/);
      const points = Array.from({ length: 1 + Math.floor(random() * 8) }, () => {
        const start = Math.floor(random() * words.length);
        const realWords = words.slice(start, start + 1 + Math.floor(random() * 6)).join(' ');
        return suggest({ topic: pick(TOPIC_IDS), label: pick(labels), quote: random() < 0.5 ? pick(lies) : realWords, isVague: random() < 0.2, isExclusion: random() < 0.2 });
      });
      const review = reviewRequest(request, { model: 'liar', result: { projectType: pick(PROJECT_TYPES), points, questions: [], conflicts: [] } });
      expect(inventedConfirmedPoints(review)).toEqual([]);
    }
  }, 30_000);
});
