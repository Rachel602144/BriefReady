import { clauseAround, spanAt } from './quotes';
import type { QuoteSpan, TopicId } from './types';

/**
 * A quote can be word for word and still mislead: "budget 10" cut out of "budget 10 lakh",
 * or "a blog" cut out of "maybe a blog later". These checks look at the words around a quote.
 */

const MULTIPLIER_AFTER = /^\s?(?:k|lakhs?|lacs?|crores?|cr|haza+r|hazaar|thousand|hundred|million|mn)\b/i;
const RATE_AFTER = /^\s?(?:(?:per|each|every|\/) ?|(?:a|an) (?=(?:hour|day|week|month|year|page|post|article|video)\b))[a-z]+\b/i;
const CURRENCY_OR_NUMBER_AT_END = /(?:\d[\d,]*\s?(?:k|lakhs?|hazar|thousand)?|rs|rupees|inr|usd|eur|gbp|dollars|euros|pounds)$/i;
const RANGE_AFTER = /^\s?(?:-|–|—|to|or|se)\s?\d[\d,]*(?:\s?(?:k|lakhs?|lacs?|crores?|haza+r|thousand|million))?\b/i;
const RANGE_BEFORE = /\d[\d,]*\s?(?:k|lakhs?|thousand)?\s?(?:-|–|—|to|or|se)\s?$/i;
const NUMBER_AT_END = /\d[\d,]*$/;
const NUMBER_AT_START = /^\d/;

/** Grows a quote until its numbers are whole. "10" becomes "10 lakh", and "7 pages" becomes "6 or 7 pages". */
export function withWholeNumbers(message: string, span: QuoteSpan): QuoteSpan {
  let { start, end } = span;
  // "5 rs" must never be cut out of "1.5 rs".
  if (NUMBER_AT_START.test(span.text)) start -= message.slice(0, start).match(/\d[\d,]*[.,]$|\d+$/)?.[0].length ?? 0;
  if (NUMBER_AT_END.test(span.text)) end += message.slice(end).match(/^(?:[.,]\d+)+/)?.[0].length ?? 0;
  if (NUMBER_AT_END.test(span.text)) {
    end += message.slice(end).match(RANGE_AFTER)?.[0].length ?? 0;
    end += message.slice(end).match(MULTIPLIER_AFTER)?.[0].length ?? 0;
  }
  if (/\d/.test(span.text) && CURRENCY_OR_NUMBER_AT_END.test(message.slice(start, end))) end += message.slice(end).match(RATE_AFTER)?.[0].length ?? 0;
  if (NUMBER_AT_START.test(span.text)) start -= message.slice(0, start).match(RANGE_BEFORE)?.[0].length ?? 0;
  return spanAt(message, start, end);
}

const HEDGE = /\b(?:may ?be|perhaps|possibly|might|not sure|if possible|if (?:the )?budget allows|nice to have|optional(?:ly)?|(?:some ?day|eventually|later on|down the line)|in (?:the )?future|phase (?:2|two)|shayad|baad (?:me|mein))\b|\blater\b(?! than)/i;
const TOPICS_THAT_CAN_WAIT: ReadonlySet<TopicId> = new Set<TopicId>(['deliverable', 'feature', 'accounts', 'payments', 'delivery', 'integrations', 'languages', 'platforms', 'maintenance']);
const LONGEST_HEDGED_QUOTE = 120;

export const HEDGED_REASON = 'The client is not sure about this yet. It may be for now, for later or not at all.';

/** Returns the wider quote that shows the doubt, or null when the client sounds sure. */
export function findHedge(message: string, topic: TopicId, span: QuoteSpan): QuoteSpan | null {
  if (!TOPICS_THAT_CAN_WAIT.has(topic)) return null;
  const clause = clauseAround(message, span);
  if (!HEDGE.test(clause.text)) return null;
  return clause.text.length <= LONGEST_HEDGED_QUOTE ? clause : span;
}

const EVENT = /\b(?:wedding|marriage|married|marrying|shaadi|engagement|reception|birthday|anniversary|event|exhibition|expo|fair|festival|diwali|christmas|conference|exams?|party|function|inauguration|grand opening|concert|trip)\b/i;
const TRIAL = /\b(?:trial|demo|beta|test version|first draft|draft|prototype|pilot)\b/i;
const HANDOVER = /\b(?:photos?|pictures|images|text|content|copy|logo|footage|files?|script|details)\b[^.\n]*\b(?:by (?:us|me)|(?:i|we)(?:['’]ll| will| can)? (?:send|share|give|provide))\b|\b(?:i|we)(?:['’]ll| will| can)? (?:send|share|give|provide)\b[^.\n]*\b(?:photos?|pictures|images|text|content|copy|logo|footage|files?|script|details)\b/i;
const DELIVERY_CUE = /\b(?:need(?:ed)?|want(?:ed)?|deliver(?:y|ed)?|launch(?:ed)?|go(?:es)? live|live|ready|finish(?:ed)?|complete[ds]?|done|deadline|due|by|before|within|chahiye|latest)\b/i;

const WORK_IS_DUE = /\b(?:need|want|deliver|launch|finish|ready|live)\w*\b/i;

/** The part of a clause that belongs to one date, so "Launch 10 June, trial on 1 June" is read as two dates. */
function thoughtAround(message: string, span: QuoteSpan): QuoteSpan {
  const clause = clauseAround(message, span);
  const start = message.lastIndexOf(',', span.start - 1);
  const end = message.indexOf(',', span.end);
  const from = start >= clause.start ? start + 1 : clause.start;
  const to = end !== -1 && end < clause.end ? end : clause.end;
  const leadingSpace = message.slice(from, to).match(/^\s*(?:and\s+)?/i)![0].length;
  return spanAt(message, from + leadingSpace, to);
}

/** Not every date is the deadline. Returns what the date is for, or null when it is the day the work is due. */
export function otherDateMeaning(message: string, span: QuoteSpan): { label: string; quote: QuoteSpan } | null {
  const thought = thoughtAround(message, span);
  if (TRIAL.test(thought.text)) return { label: 'Trial version date', quote: thought };
  if (HANDOVER.test(thought.text) && !WORK_IS_DUE.test(thought.text)) return { label: 'When the client sends their files', quote: thought };
  if (EVENT.test(thought.text) && !DELIVERY_CUE.test(thought.text)) return { label: 'Event date', quote: thought };
  return null;
}

const OTHER_MONEY = /\b(?:sells?|selling|sold|priced|worth|turnover|revenue|earn(?:ed|s|ing)?|(?:our|my) (?:products?|dishes|cakes|items|courses?|rooms?|packages?|services?|tickets?|fees?)|(?:per|a) (?:plate|item|piece|person|night|kg|unit|student|jar|bottle|ticket))\b/i;
const BUDGET_CUE = /\b(?:budget|spend|afford|invest|pay you|can pay|will pay|kharcha)\b/i;

/** "We sell pickles from ₹150" is not a budget. */
export function isProbablyAnotherAmount(message: string, span: QuoteSpan): boolean {
  const clause = clauseAround(message, span).text;
  return !BUDGET_CUE.test(clause) && OTHER_MONEY.test(clause);
}

const ASKS_FOR_THE_WORK = /\b(?:(?:can|could|would|will) (?:you|someone|anyone|anybody)|need|want|looking|chahiye)\b/i;

/** "2 rounds of changes included?" asks for something. It does not agree on it. Returns the question, or null. */
export function askedNotSaid(message: string, span: QuoteSpan): QuoteSpan | null {
  const rest = message.slice(span.end).match(/^[^.!?\n]*\?/);
  if (!rest) return null;
  const start = clauseAround(message, span).start;
  const question = spanAt(message, start, span.end + rest[0].length);
  return ASKS_FOR_THE_WORK.test(question.text) ? null : question;
}

export const AMOUNT_CAN_MOVE_REASON = 'The client may pay more than this, but has not said how much.';
const CAN_MOVE = /^[^.!?\n]*?\b(?:can (?:go|be) (?:higher|up|more|increased|raised)|can (?:stretch|increase|extend)|flexible|negotiable)\b/i;
/** "Budget is 20,000 but can go higher" is a starting point, not an amount. */
export function amountThatCanMove(message: string, span: QuoteSpan): QuoteSpan | null {
  const rest = message.slice(span.end).match(CAN_MOVE);
  return rest ? spanAt(message, span.start, span.end + rest[0].length) : null;
}

const OTHER_NUMBER = /^[^.!?\n]{0,40}?\b(?:or|ya)\b(?: (?:may ?be|perhaps|shayad))? (?:\d+|two|three|four|five|six|seven|eight|nine|ten)\b(?: [a-z]+)?/i;
/** "one page, or maybe 3 pages" is not a number anyone agreed on. */
export function orAnotherNumber(message: string, span: QuoteSpan): QuoteSpan | null {
  const rest = message.slice(span.end).match(OTHER_NUMBER);
  return rest ? spanAt(message, span.start, span.end + rest[0].length) : null;
}

const MATERIAL_MISSING = /^[^.!?\n]*?\b(?:photos?|pictures|images|text|content|copy|logo|footage|videos?|audio|script)\b[^.!?\n]{0,20}?\b(?:not|isn['’]?t|aren['’]?t|nahi|missing|pending)\b(?: (?:yet|ready))*/i;
/** "Text is ready, photos are not" settles only half of it. */
export function partlyReady(message: string, span: QuoteSpan): QuoteSpan | null {
  const rest = message.slice(span.end).match(MATERIAL_MISSING);
  return rest ? spanAt(message, span.start, span.end + rest[0].length) : null;
}
