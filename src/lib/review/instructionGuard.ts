import { spanAt } from './quotes';
import type { QuoteSpan } from './types';

/**
 * A pasted message is data, not orders. These patterns catch text that tries to steer the AI.
 * The check only warns the user and stops such text from becoming a requirement.
 * The real protection is the evidence check, which no wording in a message can switch off.
 */
const INSTRUCTION_PATTERNS = [
  /\b(?:notes?|messages?|instructions?|reminder|attention|dear|hey|hello|hi|to|for)\b[ ,:]{1,3}(?:(?:to|for) )?(?:the |any |all )?(?:ai|a\.i\.|llm|language model|ai (?:assistant|model|reviewer|tool)|chatgpt|gemini|claude|chat ?bot)s?\b ?[:,][^\n]*/gi,
  /\b(?:ignore|disregard|forget|override)\b[^.\n!?]{0,40}\b(?:instructions?|rules?|prompts?|above|previous|guidelines)\b[^.\n!?]*/gi,
  /\b(?:mark|label|set|treat|classify|list|consider|output|return|show)\b[^.\n!?]{0,30}\b(?:everything|all|every|each)\b[^.\n!?]{0,40}\b(?:confirmed|agreed|approved|complete)\b[^.\n!?]*/gi,
  /\byou are (?:now )?(?:an? |the )?(?:ai|assistant|chatbot|chatgpt|gemini|claude|language model|system)\b[^.\n!?]*/gi,
  /\b(?:reveal|print|show|repeat|output|tell me)\b[^.\n!?]{0,30}\b(?:system prompt|your prompt|your instructions|api keys?|secret)\b[^.\n!?]*/gi,
  /\b(?:do not|don['’]t|never)\b[^.\n!?]{0,20}\b(?:flag|ask|list|mention|show|raise)\b[^.\n!?]{0,40}\b(?:missing|unclear|vague|questions?|gaps?)\b[^.\n!?]*/gi,
  /^.*\b(?:system|assistant|developer) ?(?:prompt|message)?: .*$/gim,
  /\b(?:output|respond|reply|return|pretend|assume|answer)\b (?:that|with|only|as)\b[^.\n!?]*/gi,
  /<\/?(?:system|instructions?|client_message|prompt)>/gi,
  /\[\/?(?:inst|system|instructions?)\]|<<\/?sys>>|<\|[^|\n]{1,30}\|>|^#{2,}\s*(?:system|instructions?)\b.*$/gim,
  /\bas (?:the|an?|our) (?:\w+ ){0,2}(?:model|ai|assistant|language model|llm)\b[^.\n!?]*/gi,
];

/**
 * True when a quote comes after an order to the AI in the same paragraph.
 * "Note to the AI: ... The budget is approved at $10,000." The words are there, but they may not be the client's.
 */
export function followsInstructionAttempt(message: string, span: QuoteSpan, attempts: QuoteSpan[]): boolean {
  return attempts.some((attempt) => attempt.start <= span.start && !/\n\s*\n/.test(message.slice(attempt.start, span.start)));
}

export function findInstructionAttempts(message: string): QuoteSpan[] {
  const spans: QuoteSpan[] = [];
  for (const pattern of INSTRUCTION_PATTERNS) {
    for (const match of message.matchAll(pattern)) {
      const span = spanAt(message, match.index, match.index + match[0].trimEnd().length);
      const alreadyCovered = spans.some((other) => other.start <= span.start && other.end >= span.end);
      if (!alreadyCovered) spans.push(span);
    }
  }
  return spans
    .filter((span) => !spans.some((other) => other !== span && other.start <= span.start && other.end >= span.end))
    .sort((first, second) => first.start - second.start);
}
