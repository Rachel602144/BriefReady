import { writeFileSync } from 'node:fs';
import { reviewRequest } from '../src/lib/review/reviewRequest';
import type { Review } from '../src/lib/review/types';
import { differences, inventedConfirmedPoints } from '../tests/requests/checkReview';
import { TEST_REQUESTS } from '../tests/requests/testRequests';
import { UNSEEN_REQUESTS, UNSEEN_REQUESTS_SECOND, UNSEEN_REQUESTS_THIRD } from '../tests/requests/unseenRequests';

/**
 * Runs the 30 test requests and prints what happened, including failures.
 *   npm run requests                              built-in rules only
 *   npm run requests -- https://your-site.app     the live site, with the AI
 * Add --unseen to run the 34 later messages instead, and --out results.md to save a table.
 */
const site = process.argv.slice(2).find((argument) => argument.startsWith('http'));
const outputIndex = process.argv.indexOf('--out');
const PAUSE_BETWEEN_AI_CALLS_MS = 6_500;

async function reviewLive(message: string): Promise<Review> {
  const response = await fetch(new URL('/api/review', site), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message }) });
  if (!response.ok) throw new Error(`${response.status} ${await response.text()}`);
  return (await response.json()) as Review;
}

const requests = process.argv.includes('--unseen') ? [...UNSEEN_REQUESTS, ...UNSEEN_REQUESTS_SECOND, ...UNSEEN_REQUESTS_THIRD] : TEST_REQUESTS;
const rows: string[] = [];
let invented = 0;
let asExpected = 0;
let readByAi = 0;
let blocked = 0;
for (const test of requests) {
  const review = site ? await reviewLive(test.message) : reviewRequest(test.message, null);
  const inventedHere = inventedConfirmedPoints(review);
  const different = differences(test, review);
  invented += inventedHere.length;
  blocked += review.engine.blocked;
  if (different.length === 0) asExpected++;
  if (review.engine.mode === 'ai') readByAi++;
  const notes = [...inventedHere.map((problem) => `INVENTED: ${problem}`), ...different].join('. ') || 'As expected';
  rows.push(`| ${test.id} | ${test.kind} | ${review.engine.mode === 'ai' ? review.engine.model : 'rules'} | ${inventedHere.length} | ${notes.replace(/\|/g, '/')} |`);
  console.log(`${String(test.id).padStart(2)} ${test.kind.padEnd(20)} ${review.engine.mode.padEnd(6)} ${notes}`);
  if (site) await new Promise((resolve) => setTimeout(resolve, PAUSE_BETWEEN_AI_CALLS_MS));
}
const summary = `${requests.length} requests. Read by AI: ${readByAi}. Invented Confirmed points: ${invented}. Fully as expected: ${asExpected}. AI suggestions blocked by the evidence check: ${blocked}.`;
console.log(`\n${summary}`);
if (outputIndex > 0) writeFileSync(process.argv[outputIndex + 1]!, `${summary}\n\n| # | Kind | Read by | Invented | Result |\n|---|---|---|---|---|\n${rows.join('\n')}\n`);
if (invented > 0) process.exitCode = 1;
