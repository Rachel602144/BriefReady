import { findQuote, numbersIn, spansOverlap } from './quotes';
import type { CheckedPoint } from './evidenceGate';
import type { QuoteSpan, ReviewConflict, SuggestedConflict, TopicId } from './types';
import { COLOURS_LABEL } from './rulesReader';
import { findVagueWords } from './vagueWords';

type Conflict = Omit<ReviewConflict, 'id'>;

const unitOf = (text: string) => text.toLowerCase().match(/page|screen|post|product|design|video|clip|reel|option|concept|article|flyer|poster|banner|logo|second|sec|minute|min/)?.[0] ?? '';

/** A date written as "within 3 days" is close; a date with a month name is judged only against other dates. */
function daysAllowed(text: string): number | null {
  const match = text.toLowerCase().match(/(?:in|within|under|inside)\s+(?:the next\s+)?(\S+)(?:\s?(?:-|to)\s?\S+)?\s+(hour|day|week|month)/);
  if (/\b(?:tomorrow|tonight|kal)\b/i.test(text)) return 1;
  if (!match) return null;
  const amount = Number([...numbersIn(match[1]!)][0]);
  if (!amount) return null;
  return { hour: amount / 24, day: amount, week: amount * 7, month: amount * 30 }[match[2] as 'hour' | 'day' | 'week' | 'month'];
}

function comparePair(points: CheckedPoint[], topic: TopicId, explanation: string, includeEstimates = false): Conflict[] {
  const confirmed = points.filter((point) => point.topic === topic && (point.status === 'confirmed' || (includeEstimates && point.status === 'unclear')));
  const conflicts: Conflict[] = [];
  for (let first = 0; first < confirmed.length; first++) {
    for (let second = first + 1; second < confirmed.length; second++) {
      const a = confirmed[first]!.quotes[0]!;
      const b = confirmed[second]!.quotes[0]!;
      if (spansOverlap(a, b) || unitOf(a.text) !== unitOf(b.text)) continue;
      const numbersA = numbersIn(a.text);
      const numbersB = numbersIn(b.text);
      if (numbersA.size === 0 || numbersB.size === 0) continue;
      const sameNumbers = [...numbersA].some((number) => numbersB.has(number));
      if (!sameNumbers) conflicts.push({ kind: 'contradiction', explanation, quotes: [a, b] });
    }
  }
  return conflicts.slice(0, 1);
}

/** The contradiction a point is part of, if any. */
export function contradictionOf(point: { quotes: QuoteSpan[] }, conflicts: ReviewConflict[]): ReviewConflict | undefined {
  return conflicts.find((conflict) => conflict.kind === 'contradiction' && conflict.quotes.some((quote) => point.quotes.some((own) => spansOverlap(own, quote))));
}

export function findConflicts(message: string, points: CheckedPoint[], suggested: SuggestedConflict[]): Conflict[] {
  const conflicts: Conflict[] = [
    ...comparePair(points, 'scope_size', 'The message gives two different amounts for the same thing.'),
    ...comparePair(points, 'budget', 'The message gives two different budgets.', true),
    ...comparePair(points, 'duration', 'The message gives two different lengths.'),
  ];

  const confirmedDates = points.filter((point) => point.topic === 'launch_date' && point.status === 'confirmed').map((point) => point.quotes[0]!);
  const monthOf = (text: string) => text.toLowerCase().match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/)?.[1];
  for (const first of confirmedDates) {
    const second = confirmedDates.find((other) => {
      if (other.start <= first.start || spansOverlap(first, other)) return false;
      const bothCalendar = monthOf(first.text) && monthOf(other.text);
      const bothRelative = daysAllowed(first.text) && daysAllowed(other.text);
      if (bothCalendar) return first.text.toLowerCase().match(/\d+/)?.[0] !== other.text.toLowerCase().match(/\d+/)?.[0] || monthOf(first.text) !== monthOf(other.text);
      return Boolean(bothRelative) && daysAllowed(first.text) !== daysAllowed(other.text);
    });
    if (second) {
      conflicts.push({ kind: 'contradiction', explanation: 'The message gives two different dates.', quotes: [first, second] });
      break;
    }
  }

  const features = points.filter((point) => point.status === 'confirmed' && !point.isExclusion && (point.category === 'features'));
  for (const exclusion of points.filter((point) => point.isExclusion)) {
    const unwanted = exclusion.label.replace(/^Not wanted:\s*/i, '').toLowerCase();
    const keyWords = unwanted.split(/\W+/).filter((word) => word.length > 3).map((word) => word.replace(/(?:ing|s)$/, ''));
    const clash = features.find((feature) => !exclusion.quotes.some((quote) => spansOverlap(quote, feature.quotes[0]!))
      && keyWords.length > 0 && keyWords.every((word) => `${feature.label} ${feature.quotes[0]!.text}`.toLowerCase().includes(word)));
    if (clash) conflicts.push({ kind: 'contradiction', explanation: 'The message asks for something and also says not to include it.', quotes: [clash.quotes[0]!, exclusion.quotes[0]!] });
  }

  const colours = points.filter((point) => point.label === COLOURS_LABEL && !point.isExclusion).map((point) => point.quotes[0]!);
  const languages = points.filter((point) => point.topic === 'languages').map((point) => point.quotes[0]!);
  for (const [quotes, explanation] of [
    [colours, 'The message limits the colours and then asks for other ones.'],
    [languages, 'The message limits the language and then asks for another one.'],
  ] as const) {
    const strict = quotes.find((quote) => /\bonly\b/i.test(message.slice(quote.start, quote.end + 6)) || /\bonly\s+(?:in |use )?$/i.test(message.slice(0, quote.start)));
    const other = strict && quotes.find((quote) => quote !== strict && !spansOverlap(quote, strict) && !quote.text.toLowerCase().split(/\W+/).some((word) => !['and', 'in'].includes(word) && strict.text.toLowerCase().includes(word)));
    if (strict && other) conflicts.push({ kind: 'contradiction', explanation, quotes: [strict, other] });
  }

  const vagueWords = findVagueWords(message);
  const spanOf = (pattern: RegExp) => {
    const match = vagueWords.find((vague) => pattern.test(vague.text));
    return match ? { start: match.start, end: match.end, text: message.slice(match.start, match.end) } : null;
  };
  const simple = spanOf(/^(?:simple|basic)/i);
  if (simple && features.length >= 4) {
    conflicts.push({ kind: 'concern', explanation: `The client calls it “${simple.text}”, but asks for ${features.length} features.`, quotes: [simple, features[0]!.quotes[0]!] });
  }
  const tightDate = confirmedDates.find((quote) => (daysAllowed(quote.text) ?? Infinity) <= 7);
  const rushed = tightDate ?? spanOf(/a\.?s\.?a\.?p|soon as|urgent|immediately|quick|jaldi|turant/i);
  if (rushed && features.length >= 5) {
    conflicts.push({ kind: 'concern', explanation: `${features.length} features may not fit in the time the client has in mind.`, quotes: [rushed, features[0]!.quotes[0]!] });
  }
  const lowBudget = spanOf(/budget|cheap|affordable|low|sasta/i);
  const premium = spanOf(/premium|luxur|high[- ]end|world[- ]class|top[- ]notch/i);
  if (lowBudget && premium) conflicts.push({ kind: 'concern', explanation: 'The client wants a premium result on a small budget.', quotes: [lowBudget, premium] });

  for (const suggestion of suggested) {
    const first = findQuote(message, suggestion.firstQuote);
    const second = findQuote(message, suggestion.secondQuote);
    if (!first || !second || spansOverlap(first, second) || !suggestion.explanation.trim()) continue;
    const alreadyKnown = conflicts.some((conflict) => conflict.quotes.some((quote) => spansOverlap(quote, first)) && conflict.quotes.some((quote) => spansOverlap(quote, second)));
    if (!alreadyKnown) conflicts.push({ kind: suggestion.isCertain ? 'contradiction' : 'concern', explanation: suggestion.explanation.trim(), quotes: [first, second] });
  }
  return conflicts.slice(0, 5);
}
