import type { QuoteSpan } from './types';

/**
 * Finds a claimed quote in the original message.
 *
 * Only differences a reader cannot see are forgiven: letter case, curly or straight quote marks,
 * dash style and the amount of white space. Any other difference means the client did not write it.
 */

const CHARACTER_EQUIVALENTS: Record<string, string> = {
  '\u2018': "'", '\u2019': "'", '\u201A': "'", '\u02BC': "'", '`': "'",
  '\u201C': '"', '\u201D': '"', '\u201E': '"',
  '\u2010': '-', '\u2011': '-', '\u2012': '-', '\u2013': '-', '\u2014': '-', '\u2212': '-',
};

interface NormalisedText {
  text: string;
  /** originalIndex[i] is where character i of `text` sits in the original. */
  originalIndex: number[];
}

function normalise(original: string): NormalisedText {
  let text = '';
  const originalIndex: number[] = [];
  let previousWasSpace = true;
  for (let index = 0; index < original.length; index++) {
    const character = original[index]!;
    if (/[\s\u00A0\u200B]/.test(character)) {
      if (!previousWasSpace) {
        text += ' ';
        originalIndex.push(index);
        previousWasSpace = true;
      }
      continue;
    }
    previousWasSpace = false;
    const lowered = (CHARACTER_EQUIVALENTS[character] ?? character).toLowerCase();
    for (const piece of lowered) {
      text += piece;
      originalIndex.push(index);
    }
  }
  return { text, originalIndex };
}

const isWordCharacter = (character: string | undefined) => character !== undefined && /[\p{L}\p{N}]/u.test(character);

function trimClaim(claim: string): string {
  return claim.replace(/^[\s"'\u2018\u2019\u201C\u201D.,;:!?]+|[\s"'\u2018\u2019\u201C\u201D.,;:!?]+$/g, '');
}

export function findAllQuotes(original: string, claimedQuote: string): QuoteSpan[] {
  const needle = normalise(trimClaim(claimedQuote)).text.trim();
  if (needle.length < 2) return [];
  const haystack = normalise(original);
  const spans: QuoteSpan[] = [];
  let from = 0;
  while (from <= haystack.text.length) {
    const position = haystack.text.indexOf(needle, from);
    if (position === -1) break;
    from = position + 1;
    const lastPosition = position + needle.length - 1;
    const startsInsideWord = isWordCharacter(needle[0]) && isWordCharacter(haystack.text[position - 1]);
    const endsInsideWord = isWordCharacter(needle.at(-1)) && isWordCharacter(haystack.text[lastPosition + 1]);
    if (startsInsideWord || endsInsideWord) continue;
    const start = haystack.originalIndex[position]!;
    const end = haystack.originalIndex[lastPosition]! + 1;
    spans.push({ start, end, text: original.slice(start, end) });
  }
  return spans;
}

export function findQuote(original: string, claimedQuote: string): QuoteSpan | null {
  return findAllQuotes(original, claimedQuote)[0] ?? null;
}

export function spanAt(original: string, start: number, end: number): QuoteSpan {
  return { start, end, text: original.slice(start, end) };
}

export const spansOverlap = (first: QuoteSpan, second: QuoteSpan) => first.start < second.end && second.start < first.end;

/** The part of the sentence around a quote, up to the nearest full stop, line break or "but". */
export function clauseAround(original: string, span: QuoteSpan): QuoteSpan {
  const boundary = /[.!?\n;]|,?\s+but\s+|,?\s+however\s+|,?\s+lekin\s+/gi;
  let start = 0;
  let end = original.length;
  for (const match of original.matchAll(boundary)) {
    const isDecimalPoint = match[0] === '.' && /\w/.test(original[match.index + 1] ?? '');
    if (isDecimalPoint) continue;
    const matchEnd = match.index + match[0].length;
    if (matchEnd <= span.start) start = matchEnd;
    else if (match.index >= span.end) {
      end = match.index;
      break;
    }
  }
  while (start < end && /\s/.test(original[start]!)) start++;
  while (end > start && /\s/.test(original[end - 1]!)) end--;
  return spanAt(original, start, end);
}

const NEGATION = /\b(?:no|not|never|without|don'?t|doesn'?t|do not|does not|didn'?t|won'?t|isn'?t|shouldn'?t|needn'?t|nahi|nahin|mat)\b/i;
const HARMLESS_NEGATION = /\b(?:not only|no later than|no more than|not more than|no longer than|not sure|no problem|no rush|no issues?|nothing)\b/gi;

/** True when the words just before a quote turn it into its opposite, as in "we don't want online orders". */
export function isNegated(original: string, span: QuoteSpan): boolean {
  const clause = clauseAround(original, span);
  const before = original
    .slice(clause.start, span.start)
    .replace(/[\u2018\u2019]/g, "'")
    .replace(HARMLESS_NEGATION, (phrase) => ' '.repeat(phrase.length));
  // A comma followed by a new subject starts a new thought: "no blog, we need a shop".
  const firstWord = span.text.match(/^\S+/)?.[0] ?? '';
  const thought = (before + firstWord).split(/,\s*(?=(?:i|we|it|they|he|she|just|only|please|and i|and we)\b)/i).at(-1)!.replace(firstWord, '');
  const after = original.slice(span.end, clause.end);
  return NEGATION.test(thought) || /^\s+(?:is |are )?(?:not (?:needed|required|wanted|necessary)|nahi chahiye)\b/i.test(after);
}

const NUMBER_WORDS: Record<string, string> = {
  one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', ten: '10',
  eleven: '11', twelve: '12', fifteen: '15', twenty: '20', thirty: '30', single: '1',
};

/** Numbers in a text, with "five" and "5" counted as the same number. */
export function numbersIn(text: string): Set<string> {
  const found = new Set<string>();
  for (const match of text.toLowerCase().matchAll(/\d[\d,]*(?:\.\d+)?|[a-z]+/g)) {
    const token = match[0];
    if (/^\d/.test(token)) found.add(token.replace(/,/g, ''));
    else if (NUMBER_WORDS[token]) found.add(NUMBER_WORDS[token]);
  }
  return found;
}

const TIMES: [RegExp, number][] = [[/^\s?(?:k|thousand|haza+r)\b/i, 1_000], [/^\s?(?:lakhs?|lacs?)\b/i, 100_000], [/^\s?(?:million|mn)\b/i, 1_000_000], [/^\s?(?:crores?|cr)\b/i, 10_000_000]];

/** The same numbers, plus what they add up to: "40 hazar" is 40 and also 40000. */
export function amountsIn(text: string): Set<string> {
  const found = numbersIn(text);
  for (const match of text.matchAll(/\d[\d,]*(?:\.\d+)?/g)) {
    const after = text.slice(match.index + match[0].length);
    const times = TIMES.find(([word]) => word.test(after))?.[1];
    if (times) found.add(String(Math.round(Number(match[0].replace(/,/g, '')) * times)));
  }
  return found;
}
