import { reviewRequest } from '../src/lib/review/reviewRequest';

/** Prints a review in the terminal: npx tsx scripts/tryRequest.mts "I need a modern website" */
const review = reviewRequest(process.argv.slice(2).join(' '), null);
console.log(`\n${review.projectType}\n`);
for (const point of review.points) console.log(`${point.status.padEnd(10)} ${point.label.padEnd(28)} ${point.quotes.map((quote) => `“${quote.text}”`).join(' ')}  ${point.reason}`);
for (const conflict of review.conflicts) console.log(`\n${conflict.kind}: ${conflict.explanation} ${conflict.quotes.map((quote) => `“${quote.text}”`).join(' / ')}`);
console.log('');
for (const question of review.questions) console.log(`${question.priority.padEnd(10)} ${question.question}  [${question.choices.join(' | ')}]`);
if (review.instructionAttempts.length) console.log('\nOrders to the AI:', review.instructionAttempts.map((span) => span.text));
