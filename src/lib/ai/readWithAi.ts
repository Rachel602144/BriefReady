import type { AiReading } from '@/lib/review/reviewRequest';
import { AiFailure, askGemini, type AiFailureKind, type FormatMode } from './gemini';
import { parseReaderReply } from './readerSchema';

const TIME_PER_ATTEMPT_MS = 22_000;
const TOTAL_TIME_MS = 45_000;
const SMALLEST_USEFUL_TIME_MS = 4_000;
const DEFAULT_MODELS = 'gemini-3.8-flash,gemini-3.5-flash-lite';

export type AiOutcome = { reading: AiReading; reason: null } | { reading: null; reason: string };

const REASONS: Record<AiFailureKind | 'not_set_up', string> = {
  not_set_up: 'The AI is not connected on this site.',
  busy: 'The AI is busy right now.',
  timeout: 'The AI took too long to answer.',
  rejected: 'The AI service refused the request.',
  bad_format: 'The AI service refused the request.',
  unusable: 'The AI sent an answer we could not use.',
  unreachable: 'The AI could not be reached.',
};

export const isAiConfigured = () => Boolean(process.env.GEMINI_API_KEY?.trim());
export const configuredModels = () => (process.env.GEMINI_MODELS || DEFAULT_MODELS).split(',').map((model) => model.trim()).filter(Boolean);

/**
 * Tries each model in turn. An unusable reply gets one more try on the same model,
 * and a model that refuses the schema setting is asked again with the format in words.
 * It never throws: if every model fails, the caller gets a plain reason and uses the built-in rules.
 */
export async function readWithAi(message: string): Promise<AiOutcome> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return { reading: null, reason: REASONS.not_set_up };

  const deadline = Date.now() + TOTAL_TIME_MS;
  let lastFailure: AiFailureKind = 'unreachable';
  for (const model of configuredModels()) {
    let mode: FormatMode = 'schema';
    for (let attempt = 1; attempt <= 2; attempt++) {
      const timeLeft = deadline - Date.now();
      if (timeLeft < SMALLEST_USEFUL_TIME_MS) return { reading: null, reason: REASONS[lastFailure] };
      try {
        const reply = await askGemini(message, model, apiKey, Math.min(TIME_PER_ATTEMPT_MS, timeLeft), mode);
        return { reading: { result: parseReaderReply(reply), model }, reason: null };
      } catch (error) {
        lastFailure = error instanceof AiFailure ? error.kind : 'unusable';
        // Logs say what failed, never what the client wrote.
        console.warn(`[ai] ${model} attempt ${attempt}: ${error instanceof AiFailure ? error.message : 'reply was not valid JSON'}`);
        if (lastFailure === 'bad_format') mode = 'prompt';
        else if (lastFailure !== 'unusable') break;
      }
    }
  }
  return { reading: null, reason: REASONS[lastFailure] };
}
