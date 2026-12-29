import { honestLabel, quoteOffTopic, WORK_UNIT } from './claimCheck';
import { amountsIn, clauseAround, findQuote, isNegated, numbersIn, spanAt } from './quotes';
import { AMOUNT_CAN_MOVE_REASON, amountThatCanMove, askedNotSaid, findHedge, HEDGED_REASON, isProbablyAnotherAmount, orAnotherNumber, otherDateMeaning, partlyReady, withWholeNumbers } from './quoteMeaning';
import { namesSomethingToBuild } from './rulesReader';
import { TOPIC_CATEGORY } from './topics';
import type { BlockedSuggestion, QuoteSpan, ReviewPoint, SuggestedPoint, TopicId } from './types';
import { findVagueWords } from './vagueWords';

/**
 * The rule the whole product rests on: no quote, no Confirmed.
 *
 * Every suggestion, from the AI or from the built-in rules, passes through `checkSuggestion`.
 * This is plain code. It gives the same answer for the same input, and nothing a client writes
 * and nothing the AI returns can skip it.
 */

/** Topics where the reader chooses the name. All other topics get their name from our own checklist. */
const NAMED_BY_READER: ReadonlySet<TopicId> = new Set<TopicId>(['feature', 'deliverable', 'constraint', 'integrations', 'main_job']);

export type CheckedPoint = Omit<ReviewPoint, 'id'>;
export type CheckResult = { accepted: CheckedPoint } | { blocked: BlockedSuggestion };

const HAS_NUMBER = /\d|\b(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|single)\b/i;
const HAS_CALENDAR_WORD = /\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b|\b(?:mon|tues|wednes|thurs|fri|satur|sun)day\b|\b(?:tomorrow|tonight|today|end of|kal)\b/i;
const LOOSE_TIME = /\bnext (?:week|month|year)\b|\bthis month\b|\b(?:few|couple)\b/i;
const APPROXIMATE_BEFORE = /\b(?:about|around|approx(?:imately)?|roughly|maybe|nearly|up ?to|at least|minimum|lagbhag)\s+$/i;
const SMALL_WORDS = new Set(['the', 'and', 'for', 'with', 'that', 'this', 'our', 'your', 'very', 'must', 'should', 'need', 'want', 'look', 'looking', 'but', 'really', 'have', 'please', 'super', 'also']);

/** "A logo for my shop?" still orders a logo, and "by tomorrow?" still says when. */
const STATED_NOT_ORDERED: ReadonlySet<TopicId> = new Set<TopicId>(['project_type', 'deliverable', 'main_job', 'launch_date']);
const ABOUT_THE_BUILD: ReadonlySet<TopicId> = new Set<TopicId>(['feature', 'deliverable', 'main_job']);
/** "I run a pet grooming place" is who they are, not what they want. */
function describesTheBusiness(message: string, span: QuoteSpan): boolean {
  const before = message.slice(clauseAround(message, span).start, span.start);
  return /\b(?:i|we)(?: (?:both|also|currently|already))? (?:run|own|have|operate|manage|sell|are|am|started)\b(?:(?! want| need| looking).)*$/i.test(before) && !namesSomethingToBuild(span.text)
    && !/\b(?:want|need|should|must|can|could|able|looking|would)\b/i.test(span.text);
}

/** "Let me know timeline" is a question for the freelancer. It says nothing about what the client wants. */
const ASKS_THE_FREELANCER = /\b(?:let me know|tell me|share your|send (?:me )?your|what(?:['’]s| is| are) your|how (?:much|long|soon) (?:will|would|do|can|is|does)|kitna (?:lagega|loge|time))\b/i;

/** "Farmers may not have internet" is a fact about their lives. It is not a feature they refuse. */
const A_SITUATION = /\b(?:may|might) not\b|\b(?:do|does)(?:n['’]?t| not) (?:have|know|work)\b/i;
const A_PROBLEM = /\b(?:can(?:no|['’]?)t|not working|(?:is |site |website |app )down|broken|hacked|crash(?:ed|es|ing)?|stopped working|does(?:n['’]?t| not) work)\b/i;
/** "not too fancy" is a taste, not a clear no. */
const A_MATTER_OF_DEGREE = /\bnot (?:too|very|so|overly|that|really)\b/i;
/** A look can only be checked if it names colours, fonts or files. "vintage" and "elegant" are up to the reader. */
const CHECKABLE_LOOK = /#[0-9a-f]{3,8}\b|\b(?:black|white|red|blue|navy|green|yellow|orange|purple|pink|brown|gold|silver|gr[ea]y|beige|cream|maroon|teal|turquoise|monochrome|font|serif|helvetica|arial|roboto|dark mode|light mode|figma|brand (?:guide(?:line)?s?|colou?rs?|book)|attached|a[3-6] size|portrait|landscape|square)\b/i;

/** Topics where "confirmed" only makes sense if the quote contains a real number or date. */
function missingPrecision(message: string, topic: TopicId, span: QuoteSpan): string | null {
  const isApproximate = APPROXIMATE_BEFORE.test(message.slice(0, span.start)) || /\b(?:about|around|approx|roughly|maybe|lagbhag)\b/i.test(span.text);
  switch (topic) {
    case 'launch_date': {
      if (LOOSE_TIME.test(span.text)) return 'This gives a rough time, not a day you can plan for.';
      const dayOrMonth = span.text.match(/\b(\d{1,2})\/(\d{1,2})\b/);
      if (dayOrMonth && Number(dayOrMonth[1]) <= 12 && Number(dayOrMonth[2]) <= 12) return 'This date can be read as day/month or month/day.';
      if (!HAS_NUMBER.test(span.text) && !HAS_CALENDAR_WORD.test(span.text)) return 'There is no date or number of days in these words.';
      return null;
    }
    case 'budget':
      if (!HAS_NUMBER.test(span.text)) return 'There is no amount in these words.';
      if (isProbablyAnotherAmount(message, span)) return 'This may be a price or a sales figure, not the budget for this project.';
      return isApproximate ? 'This is an estimate, not an agreed amount.' : null;
    case 'scope_size':
    case 'duration':
      if (!HAS_NUMBER.test(span.text)) return 'There is no number in these words.';
      return isApproximate ? 'This is an estimate, so the final number can still grow.' : null;
    default:
      return null;
  }
}

/** Cuts vague words off a quote: "modern website for my bakery" becomes "website for my bakery". */
function withoutVagueWords(message: string, span: QuoteSpan, topic: TopicId): QuoteSpan | null {
  const vagueWords = findVagueWords(span.text);
  if (vagueWords.length === 0) return span;
  if (vagueWords.some((match) => match.word.topic === topic)) return null;
  const pieces: QuoteSpan[] = [];
  let cursor = 0;
  for (const match of [...vagueWords, { start: span.text.length, end: span.text.length }]) {
    let start = span.start + cursor;
    let end = span.start + match.start;
    while (start < end && !/[\p{L}\p{N}₹$€£]/u.test(message[start]!)) start++;
    while (end > start && !/[\p{L}\p{N}%]/u.test(message[end - 1]!)) end--;
    if (end > start) pieces.push(spanAt(message, start, end));
    cursor = match.end;
  }
  const meaningful = pieces
    .map((piece) => ({ piece: trimSmallWords(message, piece), }))
    .map(({ piece }) => ({ piece, words: piece.text.split(/\s+/).filter((word) => word.length > 2 && !SMALL_WORDS.has(word.toLowerCase())).length }))
    .filter(({ words }) => words > 0)
    .sort((first, second) => second.words - first.words);
  return meaningful[0]?.piece ?? null;
}

function trimSmallWords(message: string, span: QuoteSpan): QuoteSpan {
  const leading = span.text.match(/^(?:(?:and|or|but|a|an|the|very|is|with)\s+)+/i)?.[0].length ?? 0;
  const trailing = span.text.slice(leading).match(/(?:\s+(?:and|or|but|a|an|the|very|is|with|look|looking))+$/i)?.[0].length ?? 0;
  return spanAt(message, span.start + leading, Math.max(span.start + leading, span.end - trailing));
}

export function checkSuggestion(message: string, original: SuggestedPoint, foundBy: 'ai' | 'rules'): CheckResult {
  const block = (reason: string): CheckResult => ({ blocked: { label: original.label, claimedQuote: original.quote, reason } });

  if (!original.quote.trim()) return block('No quote was given, so there is no proof.');
  const exact = findQuote(message, original.quote);
  if (!exact) return block('The client never wrote these words.');
  const found = withWholeNumbers(message, exact);

  // "cost effective" is about the budget, whatever the AI files it under.
  const vagueTopic = foundBy === 'ai' && (NAMED_BY_READER.has(original.topic) || original.topic === 'look' || original.topic === 'delivery') && !original.isExclusion && found.text.split(/\s+/).length <= 4 ? findVagueWords(found.text)[0]?.word.topic : undefined;
  // "We pay 1.5 rs per word" is what you earn, not a payment page. "Start with Nashik only" is a limit, not an amount.
  const isYourPay = foundBy === 'ai' && original.topic === 'payments' && /\d/.test(found.text) && /[₹$€£]|\b(?:rs|inr|usd|rupees|dollars|euros|pounds|k|lakhs?|haza+r)\b/i.test(found.text);
  const isLimit = foundBy === 'ai' && (original.topic === 'scope_size' || original.topic === 'audience') && !/\d/.test(found.text) && /\bonly\b/i.test(found.text) && !WORK_UNIT.test(found.text) && !/^\W*(?:only )?for\b/i.test(found.text);
  const rightTopic: TopicId | undefined = vagueTopic ?? (isYourPay ? 'budget' : isLimit ? 'constraint' : undefined);
  const suggested = rightTopic ? { ...original, topic: rightTopic } : original;

  const needsHonestLabel = foundBy === 'ai' && NAMED_BY_READER.has(suggested.topic);
  const base = {
    topic: suggested.topic, category: TOPIC_CATEGORY[suggested.topic], isExclusion: suggested.isExclusion, foundBy,
    label: needsHonestLabel ? honestLabel(suggested.label.trim(), found, suggested.isExclusion) : suggested.label.trim(),
  };
  const unclear = (span: QuoteSpan, reason: string): CheckResult => ({ accepted: { ...base, isExclusion: false, status: 'unclear', quotes: [span], reason } });

  const unsupportedNumber = [...numbersIn(suggested.label)].find((number) => !amountsIn(found.text).has(number));
  if (unsupportedNumber) return block(`The number ${unsupportedNumber} is not in the client’s words.`);

  const degree = clauseAround(message, found).text.match(A_MATTER_OF_DEGREE);
  if (degree && A_MATTER_OF_DEGREE.test(message.slice(Math.max(0, found.start - 12), found.end))) {
    const start = message.lastIndexOf(degree[0], found.end);
    const span = start >= 0 && start < found.start ? spanAt(message, start, found.end) : found;
    const topic = suggested.isExclusion ? 'look' : suggested.topic;
    return { accepted: { ...base, topic, category: TOPIC_CATEGORY[topic], isExclusion: false, status: 'unclear', quotes: [span], reason: 'This says how much, not what. Two people will draw the line in different places.' } };
  }

  if (suggested.isExclusion) {
    if (A_SITUATION.test(found.text)) return { accepted: { ...base, topic: 'constraint', category: TOPIC_CATEGORY.constraint, label: honestLabel('', found, false), isExclusion: false, status: 'unclear', quotes: [found], reason: 'This describes a situation. Ask what it should mean for the work.' } };
    // Show the whole thought, so "don't" is always visible next to what is not wanted.
    const includesNegation = isNegated(`no ${found.text}`, { start: 3, end: 3 + found.text.length, text: found.text }) && /\b(?:no|not|don['’]?t|without|avoid|never|nahi)\b/i.test(found.text);
    if (!includesNegation && !isNegated(message, found)) return block('The client did not say they don’t want this.');
    const quote = includesNegation ? found : clauseAround(message, found);
    const label = /^not wanted/i.test(base.label) ? base.label : `Not wanted: ${base.label.charAt(0).toLowerCase()}${base.label.slice(1)}`;
    return { accepted: { ...base, topic: 'constraint', category: TOPIC_CATEGORY.constraint, label, status: 'confirmed', quotes: [quote], reason: '' } };
  }

  if (isNegated(message, found)) return block('The client said they do not want this.');
  if (ASKS_THE_FREELANCER.test(found.text)) return block('The client is asking you this. It is not something they told you.');
  if (foundBy === 'ai' && ABOUT_THE_BUILD.has(suggested.topic) && describesTheBusiness(message, found)) return block('These words describe the client’s business, not the work.');
  if (foundBy === 'ai' && ABOUT_THE_BUILD.has(suggested.topic) && A_PROBLEM.test(found.text)) return unclear(found, 'This describes a problem, not what must be true when you are done.');
  const offTopic = quoteOffTopic(suggested.topic, found.text, clauseAround(message, found).text);
  if (offTopic) return block(offTopic);
  if (suggested.isVague && suggested.topic !== 'launch_date') return unclear(found, suggested.reason.trim() || 'These words can mean different things to different people.');

  const imprecise = missingPrecision(message, suggested.topic, found);
  const otherDate = suggested.topic === 'launch_date' ? otherDateMeaning(message, found) : null;
  if (otherDate) {
    return { accepted: { ...base, topic: 'constraint', category: TOPIC_CATEGORY.constraint, label: otherDate.label, status: imprecise ? 'unclear' : 'confirmed', quotes: [otherDate.quote], reason: imprecise ?? '' } };
  }
  if (suggested.isVague) return unclear(found, suggested.reason.trim() || imprecise || 'These words can mean different things to different people.');
  if (imprecise) return unclear(found, imprecise);
  const hedged = findHedge(message, suggested.topic, found);
  if (hedged) return unclear(hedged, HEDGED_REASON);

  const question = STATED_NOT_ORDERED.has(suggested.topic) ? null : askedNotSaid(message, found);
  if (question) return unclear(question, 'The client is asking about this, so it is not agreed yet.');
  const secondNumber = ['scope_size', 'budget', 'duration', 'revisions'].includes(suggested.topic) ? orAnotherNumber(message, found) : null;
  if (secondNumber) return unclear(secondNumber, 'The client gives two numbers and has not chosen one.');
  const movingAmount = suggested.topic === 'budget' ? amountThatCanMove(message, found) : null;
  if (movingAmount) return unclear(movingAmount, AMOUNT_CAN_MOVE_REASON);
  const halfReady = suggested.topic === 'content_owner' ? partlyReady(message, found) : null;
  if (halfReady) return unclear(halfReady, 'Only a part of the material is ready.');

  const solidQuote = withoutVagueWords(message, found, suggested.topic);
  if (!solidQuote) {
    const vague = findVagueWords(found.text)[0]!;
    return unclear(found, vague.word.consequence);
  }
  if (suggested.topic === 'look' && !CHECKABLE_LOOK.test(solidQuote.text)) return unclear(found, 'Two people can picture completely different designs, and the first draft gets rejected.');
  if (suggested.topic === 'project_type' && !namesSomethingToBuild(solidQuote.text)) return unclear(found, 'These words describe the client’s business, not what you should make.');
  return { accepted: { ...base, status: 'confirmed', quotes: [solidQuote], reason: '' } };
}
