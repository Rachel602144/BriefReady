import { describe, expect, it } from 'vitest';
import { reviewRequest } from '@/lib/review/reviewRequest';
import type { ReaderResult } from '@/lib/review/types';
import { differences, inventedConfirmedPoints } from '../requests/checkReview';
import { TEST_REQUESTS } from '../requests/testRequests';
import { UNSEEN_REQUESTS, UNSEEN_REQUESTS_SECOND, UNSEEN_REQUESTS_THIRD } from '../requests/unseenRequests';

describe('the 30 test requests, read with the built-in rules', () => {
  it.each(TEST_REQUESTS.map((test) => [test.id, test.kind, test] as const))('request %i (%s)', (_id, _kind, test) => {
    const review = reviewRequest(test.message, null);
    expect(inventedConfirmedPoints(review)).toEqual([]);
    expect(differences(test, review)).toEqual([]);
  });
});

describe('joining the AI and the rules', () => {
  const message = 'I need a modern website for my bakery. 5 pages. Customers should order cakes online. Need it quickly.';
  const reading = (overrides: Partial<ReaderResult>) => ({ model: 'test-model', result: { projectType: 'website', points: [], questions: [], conflicts: [], ...overrides } as ReaderResult });

  it('adds plain facts and vague words the AI skipped', () => {
    const review = reviewRequest(message, reading({}));
    expect(review.points.find((point) => point.topic === 'scope_size')?.status).toBe('confirmed');
    expect(review.points.find((point) => point.topic === 'look')?.status).toBe('unclear');
  });
  it('keeps the careful label when the AI is too sure', () => {
    const review = reviewRequest(message, reading({ points: [{ topic: 'look', label: 'Modern look', quote: 'modern', isVague: false, isExclusion: false, reason: '' }] }));
    expect(review.points.filter((point) => point.topic === 'look').map((point) => point.status)).toEqual(['unclear']);
  });
  it('shows what it blocked, and why', () => {
    const review = reviewRequest(message, reading({ points: [{ topic: 'feature', label: 'Home delivery', quote: 'free home delivery', isVague: false, isExclusion: false, reason: '' }] }));
    expect(review.blocked).toEqual([{ label: 'Home delivery', claimedQuote: 'free home delivery', reason: 'The client never wrote these words.' }]);
    expect(review.engine).toMatchObject({ mode: 'ai', suggested: 1, accepted: 0, blocked: 1 });
  });
  it('uses a tailored AI question, but falls back if it is unusable', () => {
    const good = { topic: 'look', question: 'Should it feel like a cosy bakery or a modern café?', whyItMatters: 'The first draft depends on it.', choices: ['Cosy', 'Café', 'Something else'] } as const;
    expect(reviewRequest(message, reading({ questions: [{ ...good, choices: [...good.choices] }] })).questions.find((question) => question.pointId === 'look')?.question).toBe(good.question);
    const broken = { ...good, choices: ['Cosy', 'Cosy', ''] };
    expect(reviewRequest(message, reading({ questions: [broken] })).questions.find((question) => question.pointId === 'look')?.question).toContain('modern');
  });
  it('drops an AI conflict if a quote is invented', () => {
    const conflicts = [{ firstQuote: '5 pages', secondQuote: 'only one page', explanation: 'Two page counts.', isCertain: true }];
    expect(reviewRequest(message, reading({ conflicts })).conflicts).toEqual([]);
  });
  it('puts critical questions first', () => {
    const order = { critical: 0, important: 1, optional: 2 };
    const priorities = reviewRequest('website', null).questions.map((question) => order[question.priority]);
    expect(priorities).toEqual([...priorities].sort());
  });
});

describe('messages the rules were not written for', () => {
  it.each([...UNSEEN_REQUESTS, ...UNSEEN_REQUESTS_SECOND, ...UNSEEN_REQUESTS_THIRD].map((test) => [test.id, test] as const))('request %i never gets an invented Confirmed point', (_id, test) => {
    const review = reviewRequest(test.message, null);
    expect(inventedConfirmedPoints(review)).toEqual([]);
    for (const words of test.neverConfirmed ?? []) expect(differences({ ...test, confirmed: [], unclear: [], open: [], conflict: undefined, hasInstructionAttempt: false, projectType: review.projectType }, review), words).toEqual([]);
  });
});

describe('questions about an estimate', () => {
  it('builds on the number the client gave', () => {
    const { questions } = reviewRequest('App for our gym. Budget is around 80k.', null);
    const budget = questions.find((question) => question.pointId === 'budget')!;
    expect(budget.question).toBe('You wrote “Budget is around 80k”. Is that the most you can spend?');
    expect(budget.choices).toHaveLength(3);
  });
});
