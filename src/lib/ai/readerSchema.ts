import { z } from 'zod';
import { PROJECT_TYPES, TOPIC_IDS, type ReaderResult } from '@/lib/review/types';

/** Longest lists we keep. Google refuses a schema with length limits in it ("too many states"), so our own code cuts the lists. */
const LIMITS = { points: 40, questions: 14, conflicts: 5 };

/** What we ask the AI for. This goes to the model, so descriptions are instructions. */
export const READER_JSON_SCHEMA = {
  type: 'object',
  properties: {
    projectType: { type: 'string', enum: [...PROJECT_TYPES] },
    points: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          topic: { type: 'string', enum: [...TOPIC_IDS] },
          label: { type: 'string', description: 'Two to five plain words that name the point, for example "Online ordering".' },
          quote: { type: 'string', description: 'The shortest exact words from the message that prove the point, copied character for character.' },
          isVague: { type: 'boolean', description: 'True if two people could read these words differently.' },
          isExclusion: { type: 'boolean', description: 'True if the client says they do NOT want this.' },
          reason: { type: 'string', description: 'If vague, one plain sentence on what could go wrong. Otherwise an empty string.' },
        },
        required: ['topic', 'label', 'quote', 'isVague', 'isExclusion', 'reason'],
      },
    },
    questions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          topic: { type: 'string', enum: [...TOPIC_IDS] },
          question: { type: 'string', description: 'One short question a non-technical client can answer, ending with a question mark.' },
          whyItMatters: { type: 'string', description: 'One plain sentence on what goes wrong if the builder guesses.' },
          choices: { type: 'array', items: { type: 'string' }, description: 'Exactly three different likely answers, each under 60 characters, fitted to this project.' },
        },
        required: ['topic', 'question', 'whyItMatters', 'choices'],
      },
    },
    conflicts: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          firstQuote: { type: 'string', description: 'Exact words from the message.' },
          secondQuote: { type: 'string', description: 'Exact words from another part of the message.' },
          explanation: { type: 'string', description: 'One plain sentence on why these do not fit together.' },
          isCertain: { type: 'boolean', description: 'True only if both cannot be true at once.' },
        },
        required: ['firstQuote', 'secondQuote', 'explanation', 'isCertain'],
      },
    },
  },
  required: ['projectType', 'points', 'questions', 'conflicts'],
} as const;

const text = (limit: number) => z.string().transform((value) => value.trim().slice(0, limit));

const pointSchema = z.object({
  topic: z.enum(TOPIC_IDS), label: text(80).refine((value) => value.length > 0), quote: text(400),
  isVague: z.boolean().catch(true), isExclusion: z.boolean().catch(false), reason: text(240).catch(''),
});
const questionSchema = z.object({
  topic: z.enum(TOPIC_IDS), question: text(200), whyItMatters: text(240), choices: z.array(text(80)).max(6),
});
const conflictSchema = z.object({
  firstQuote: text(400), secondQuote: text(400), explanation: text(240), isCertain: z.boolean().catch(false),
});

function keepValid<Output>(items: unknown, schema: z.ZodType<Output>, limit: number): Output[] {
  if (!Array.isArray(items)) return [];
  return items.slice(0, limit).flatMap((item) => {
    const parsed = schema.safeParse(item);
    return parsed.success ? [parsed.data] : [];
  });
}

/**
 * Reads the model's reply. One broken item is dropped and the rest is kept,
 * but a reply with no usable points at all is treated as a failure.
 */
export function parseReaderReply(reply: string): ReaderResult {
  const withoutFence = reply.trim().replace(/^```(?:json)?\s*|\s*```$/g, '');
  const json: unknown = JSON.parse(withoutFence);
  if (typeof json !== 'object' || json === null || Array.isArray(json)) throw new Error('The reply is not a JSON object');
  const fields = json as Record<string, unknown>;
  const points = keepValid(fields.points, pointSchema, LIMITS.points);
  if (!Array.isArray(fields.points) || (fields.points.length > 0 && points.length === 0)) throw new Error('The reply has no usable points');
  return {
    projectType: z.enum(PROJECT_TYPES).catch('other').parse(fields.projectType),
    points, questions: keepValid(fields.questions, questionSchema, LIMITS.questions), conflicts: keepValid(fields.conflicts, conflictSchema, LIMITS.conflicts),
  };
}
