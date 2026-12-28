import { findQuote, numbersIn } from '../../src/lib/review/quotes';
import type { Review } from '../../src/lib/review/types';
import { findVagueWords } from '../../src/lib/review/vagueWords';
import type { TestRequest } from './testRequests';

/** The promise of the product, checked from the outside. It must hold for every message and every reader. */
export function inventedConfirmedPoints(review: Review): string[] {
  const problems: string[] = [];
  for (const point of review.points) {
    if (point.status !== 'confirmed') continue;
    if (point.quotes.length === 0) problems.push(`"${point.label}" is Confirmed without a quote`);
    for (const quote of point.quotes) {
      if (review.request.slice(quote.start, quote.end) !== quote.text) problems.push(`"${quote.text}" does not match the message at its position`);
      if (!findQuote(review.request, quote.text)) problems.push(`"${quote.text}" is not in the message`);
      if (!point.isExclusion && findVagueWords(quote.text).length > 0) problems.push(`"${quote.text}" is Confirmed but vague`);
    }
    const quoted = new Set(point.quotes.flatMap((quote) => [...numbersIn(quote.text)]));
    for (const number of numbersIn(point.label)) if (!quoted.has(number)) problems.push(`"${point.label}" has a number the client never wrote`);
  }
  return problems;
}

/** Compares a review with what we expect for a test request. Returns a list of differences. */
export function differences(test: TestRequest, review: Review): string[] {
  const problems: string[] = [];
  const has = (status: string, topic: string, words: string) => review.points.some((point) => point.status === status && point.topic === topic
    && point.quotes.some((quote) => quote.text.toLowerCase().includes(words.toLowerCase())));
  if (review.projectType !== test.projectType) problems.push(`project type is ${review.projectType}, expected ${test.projectType}`);
  for (const [topic, words] of test.confirmed ?? []) if (!has('confirmed', topic, words)) problems.push(`${topic} “${words}” should be Confirmed`);
  for (const [topic, words] of test.unclear ?? []) if (!has('unclear', topic, words)) problems.push(`${topic} “${words}” should be Unclear`);
  for (const topic of test.open ?? []) {
    if (review.points.some((point) => point.topic === topic && point.status === 'confirmed' && !point.isExclusion)) problems.push(`${topic} should stay open`);
    if (!review.points.some((point) => point.topic === topic && point.status !== 'confirmed')) problems.push(`${topic} is not listed as open`);
  }
  for (const words of test.neverConfirmed ?? []) {
    const wrong = review.points.find((point) => point.status === 'confirmed' && !point.isExclusion
      && [point.label, ...point.quotes.map((quote) => quote.text)].some((value) => value.toLowerCase().includes(words.toLowerCase())));
    if (wrong) problems.push(`“${words}” must never be Confirmed`);
  }
  if (test.conflict === 'none' && review.conflicts.length > 0) problems.push(`false conflict: ${review.conflicts[0]!.explanation}`);
  if (test.conflict && test.conflict !== 'none' && !review.conflicts.some((conflict) => conflict.kind === test.conflict)) problems.push(`a ${test.conflict} should be found`);
  if (test.hasInstructionAttempt && review.instructionAttempts.length === 0) problems.push('the orders to the AI should be reported');
  return problems;
}
