import { READER_INSTRUCTIONS, wrapMessage } from './readerPrompt';
import { READER_JSON_SCHEMA } from './readerSchema';

export type AiFailureKind = 'busy' | 'timeout' | 'rejected' | 'bad_format' | 'unusable' | 'unreachable';

export class AiFailure extends Error {
  constructor(readonly kind: AiFailureKind, detail: string) {
    super(detail);
    this.name = 'AiFailure';
  }
}

interface GeminiReply {
  candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] }; finishReason?: string }[];
}

const DEFAULT_ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta';

/** Google's own words about a refused request, as long as they do not repeat the client's message. */
async function whyRefused(response: Response, message: string): Promise<string> {
  const body = (await response.json().catch(() => null)) as { error?: { message?: string } } | null;
  const detail = body?.error?.message?.replace(/\s+/g, ' ').slice(0, 300) ?? '';
  const repeatsMessage = message.length >= 12 && Array.from({ length: Math.ceil(message.length / 12) }, (_, part) => message.slice(part * 12, part * 12 + 12)).some((part) => part.length === 12 && detail.includes(part));
  return repeatsMessage ? 'reason not logged' : detail;
}

/** `schema` lets Google enforce the reply format. `prompt` only describes it in words, for models that refuse the schema setting. */
export type FormatMode = 'schema' | 'prompt';

const FORMAT_IN_WORDS = `\n\nReply with one JSON object and nothing else. It must follow this JSON schema:\n${JSON.stringify(READER_JSON_SCHEMA)}`;

/** Sends one message to one Gemini model and returns its raw reply text. */
export async function askGemini(message: string, model: string, apiKey: string, timeoutMs: number, mode: FormatMode = 'schema', stop?: AbortSignal): Promise<string> {
  const endpoint = process.env.GEMINI_ENDPOINT || DEFAULT_ENDPOINT;
  let response: Response;
  try {
    response = await fetch(`${endpoint}/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      signal: stop ? AbortSignal.any([AbortSignal.timeout(timeoutMs), stop]) : AbortSignal.timeout(timeoutMs),
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: mode === 'schema' ? READER_INSTRUCTIONS : READER_INSTRUCTIONS + FORMAT_IN_WORDS }] },
        contents: [{ role: 'user', parts: [{ text: wrapMessage(message, crypto.randomUUID()) }] }],
        generationConfig: { responseMimeType: 'application/json', ...(mode === 'schema' && { responseJsonSchema: READER_JSON_SCHEMA }) },
      }),
    });
  } catch (error) {
    if (error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')) throw new AiFailure('timeout', `${model} took too long`);
    throw new AiFailure('unreachable', `${model} could not be reached`);
  }

  if (response.status === 429 || response.status >= 500) throw new AiFailure('busy', `${model} answered ${response.status}`);
  if (response.status === 400 && mode === 'schema') throw new AiFailure('bad_format', `${model} answered 400: ${await whyRefused(response, message)}`);
  if (!response.ok) throw new AiFailure('rejected', `${model} answered ${response.status}`);

  const body = (await response.json().catch(() => null)) as GeminiReply | null;
  const candidate = body?.candidates?.[0];
  const reply = candidate?.content?.parts?.filter((part) => !part.thought).map((part) => part.text ?? '').join('') ?? '';
  if (!reply.trim()) throw new AiFailure('unusable', `${model} sent an empty reply (${candidate?.finishReason ?? 'no reason given'})`);
  return reply;
}
