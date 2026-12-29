import type { AiReading } from '@/lib/review/reviewRequest';
import type { ReaderResult } from '@/lib/review/types';
import { AiFailure, askGemini, type AiFailureKind, type FormatMode } from './gemini';
import { parseReaderReply } from './readerSchema';

const TIME_PER_ATTEMPT_MS = 10_000;
const TOTAL_TIME_MS = 14_000;
/** How long one model gets before the next one is asked as well. The first good answer wins. */
const headStartMs = () => Number(process.env.AI_HEAD_START_MS) || 2_500;
/** "Busy" and "slow" often pass within seconds, so the first models get one more turn, after this pause if all of them were busy. */
const pauseWhenBusyMs = () => Number(process.env.AI_BUSY_PAUSE_MS) || 1_500;
const MODELS_ASKED_AGAIN = 2;

/** On the free plan the Lite models allow 500 requests a day each, the others only 20. So the Lite ones go first. */
const DEFAULT_MODELS = 'gemini-3.5-flash-lite,gemini-3.1-flash-lite,gemini-3.8-flash,gemini-3.6-flash';
/** Models that refused the schema setting, so later requests do not waste a call finding out again. */
const wantsFormatInWords = new Set<string>();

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

type ModelOutcome = { result: ReaderResult } | { failure: AiFailureKind };

/**
 * Asks one model. A reply we cannot use gets one more try,
 * and a model that refuses the schema setting is asked again with the format in words.
 */
async function askModel(message: string, model: string, apiKey: string, stop: AbortSignal): Promise<ModelOutcome> {
  let mode: FormatMode = wantsFormatInWords.has(model) ? 'prompt' : 'schema';
  let failure: AiFailureKind = 'unreachable';
  for (let attempt = 1; attempt <= 2 && !stop.aborted; attempt++) {
    try {
      return { result: parseReaderReply(await askGemini(message, model, apiKey, TIME_PER_ATTEMPT_MS, mode, stop)) };
    } catch (error) {
      if (stop.aborted) break;
      failure = error instanceof AiFailure ? error.kind : 'unusable';
      // Logs say what failed, never what the client wrote.
      console.warn(`[ai] ${model} attempt ${attempt}: ${error instanceof AiFailure ? error.message : 'reply was not valid JSON'}`);
      if (failure === 'bad_format') { mode = 'prompt'; wantsFormatInWords.add(model); }
      else if (failure !== 'unusable') break;
    }
  }
  return { failure };
}

/**
 * Asks the models in order. The next one joins when the one before it fails, or has not answered after a few seconds.
 * The first usable answer wins and the others are stopped. If they are all busy or slow, the first two are asked once more.
 * It never throws: if every model fails, the caller gets a plain reason and uses the built-in rules.
 */
export async function readWithAi(message: string): Promise<AiOutcome> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return { reading: null, reason: REASONS.not_set_up };

  const models = configuredModels();
  const secondTurns = models.slice(0, MODELS_ASKED_AGAIN);
  const others = new AbortController();
  return new Promise<AiOutcome>((resolve) => {
    let nextModel = 0;
    let running = 0;
    let lastFailure: AiFailureKind | null = null;
    let headStart: ReturnType<typeof setTimeout> | undefined;
    const finish = (outcome: AiOutcome) => {
      clearTimeout(headStart);
      clearTimeout(limit);
      others.abort();
      resolve(outcome);
    };
    const limit = setTimeout(() => finish({ reading: null, reason: REASONS.timeout }), TOTAL_TIME_MS);
    const askNext = () => {
      clearTimeout(headStart);
      const mayAskAgain = lastFailure === null || lastFailure === 'busy' || lastFailure === 'timeout';
      const model = models[nextModel] ?? (mayAskAgain ? secondTurns[nextModel - models.length] : undefined);
      if (!model) {
        if (running === 0) finish({ reading: null, reason: REASONS[lastFailure ?? 'timeout'] });
        return;
      }
      nextModel++;
      running++;
      headStart = setTimeout(askNext, headStartMs());
      void askModel(message, model, apiKey, others.signal).then((outcome) => {
        running--;
        if (others.signal.aborted) return;
        if ('result' in outcome) return finish({ reading: { result: outcome.result, model }, reason: null });
        lastFailure = outcome.failure;
        const allWereBusy = nextModel === models.length && running === 0 && lastFailure === 'busy';
        clearTimeout(headStart);
        if (allWereBusy) headStart = setTimeout(askNext, pauseWhenBusyMs());
        else askNext();
      });
    };
    askNext();
  });
}
