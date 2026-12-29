import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseReaderReply, READER_JSON_SCHEMA } from '@/lib/ai/readerSchema';
import { readWithAi } from '@/lib/ai/readWithAi';

/** A stand-in for Google's server, so every kind of failure can be tested without a key. */
type Reply = { status?: number; text?: string; body?: unknown; afterMs?: number };
let server: Server;
let replies: Reply[] = [];
let received: { url: string; key: string; body: Record<string, unknown> }[] = [];

const goodReply = JSON.stringify({ projectType: 'website', points: [{ topic: 'scope_size', label: 'Page count', quote: '5 pages', isVague: false, isExclusion: false, reason: '' }], questions: [], conflicts: [] });
const asGemini = (text: string) => ({ candidates: [{ content: { parts: [{ text }] }, finishReason: 'STOP' }] });

beforeEach(async () => {
  replies = [];
  received = [];
  server = createServer((request, response) => {
    let body = '';
    request.on('data', (chunk) => { body += chunk; });
    request.on('end', () => {
      received.push({ url: request.url ?? '', key: String(request.headers['x-goog-api-key']), body: JSON.parse(body) });
      const reply = replies.shift() ?? { status: 500 };
      setTimeout(() => {
        response.writeHead(reply.status ?? 200, { 'Content-Type': 'application/json' });
        response.end(JSON.stringify(reply.body ?? asGemini(reply.text ?? '')));
      }, reply.afterMs ?? 0);
    });
  });
  await new Promise<void>((resolve) => server.listen(0, resolve));
  vi.stubEnv('GEMINI_ENDPOINT', `http://127.0.0.1:${(server.address() as AddressInfo).port}`);
  vi.stubEnv('GEMINI_API_KEY', 'test-key');
  vi.stubEnv('GEMINI_MODELS', 'model-one, model-two');
  vi.stubEnv('AI_BUSY_PAUSE_MS', '10');
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(async () => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  await new Promise((resolve) => server.close(resolve));
});

describe('readWithAi', () => {
  it('reads a good reply and sends the message as marked data', async () => {
    replies = [{ text: goodReply }];
    const { reading } = await readWithAi('A website with 5 pages');
    expect(reading).toMatchObject({ model: 'model-one', result: { projectType: 'website' } });
    expect(received[0]).toMatchObject({ url: '/models/model-one:generateContent', key: 'test-key' });
    expect(JSON.stringify(received[0]!.body.contents)).toMatch(/CLIENT MESSAGE [0-9a-f-]{36}/);
  });
  it('tries the next model when the first is busy', async () => {
    replies = [{ status: 429 }, { text: goodReply }];
    expect((await readWithAi('hello')).reading?.model).toBe('model-two');
  });
  it('gives busy models one more turn before it falls back to the rules', async () => {
    replies = [{ status: 503 }, { status: 503 }, { status: 503 }, { text: goodReply }];
    expect((await readWithAi('hello')).reading?.model).toBe('model-two');
    expect(received).toHaveLength(4);
  });
  it('does not ask busy models a third time', async () => {
    replies = Array.from({ length: 9 }, () => ({ status: 503 }));
    expect((await readWithAi('hello')).reading).toBeNull();
    expect(received).toHaveLength(4);
  });
  it('sends a schema without length limits, because Google refuses those', () => {
    expect(JSON.stringify(READER_JSON_SCHEMA)).not.toMatch(/maxItems|minItems|maxLength/);
  });
  it('asks the next model as well when the first one is slow, and takes the first answer', async () => {
    vi.stubEnv('AI_HEAD_START_MS', '60');
    replies = [{ text: goodReply, afterMs: 1_500 }, { text: goodReply }];
    const started = Date.now();
    expect((await readWithAi('hello')).reading?.model).toBe('model-two');
    expect(Date.now() - started).toBeLessThan(1_000);
  });
  it('asks again in plain words when the schema setting is refused', async () => {
    replies = [{ status: 400 }, { text: `\`\`\`json\n${goodReply}\n\`\`\`` }];
    expect((await readWithAi('hello')).reading?.model).toBe('model-one');
    expect(received[0]!.body.generationConfig).toHaveProperty('responseJsonSchema');
    expect(received[1]!.body.generationConfig).toEqual({ responseMimeType: 'application/json' });
    expect(JSON.stringify(received[1]!.body.systemInstruction)).toContain('Reply with one JSON object');
  });
  it('tries again when the reply is broken JSON', async () => {
    replies = [{ text: '{"projectType": "website", "poi' }, { text: goodReply }];
    expect((await readWithAi('hello')).reading?.model).toBe('model-one');
    expect(received).toHaveLength(2);
  });
  it.each([
    ['every model is busy', [{ status: 429 }, { status: 503 }], 'The AI is busy right now.'],
    ['the key is refused', [{ status: 403 }, { status: 403 }], 'The AI service refused the request.'],
    ['replies are empty', [{ text: '' }, { text: '' }, { text: '' }, { text: '' }], 'The AI sent an answer we could not use.'],
    ['a reply is blocked', [{ body: { candidates: [{ finishReason: 'SAFETY' }] } }, { body: {} }, { body: [] }, { body: null }], 'The AI sent an answer we could not use.'],
  ])('gives a plain reason when %s', async (_name, failures, reason) => {
    replies = failures as Reply[];
    expect(await readWithAi('hello')).toEqual({ reading: null, reason });
  });
  it('says so when no key is set, and never logs the client’s message', async () => {
    replies = [{ status: 500 }, { status: 500 }];
    await readWithAi('SECRET-MESSAGE');
    expect(JSON.stringify(vi.mocked(console.warn).mock.calls)).not.toContain('SECRET-MESSAGE');
    vi.stubEnv('GEMINI_API_KEY', '');
    expect((await readWithAi('hello')).reason).toBe('The AI is not connected on this site.');
  });
});

describe('parseReaderReply', () => {
  it('drops one broken item and keeps the rest', () => {
    const reply = JSON.parse(goodReply) as { points: unknown[] };
    reply.points.push({ topic: 'unknown_topic', label: 'x', quote: 'y' }, null, { topic: 'look', label: 'Look', quote: 'modern' });
    expect(parseReaderReply(JSON.stringify(reply)).points.map((point) => [point.topic, point.isVague])).toEqual([['scope_size', false], ['look', true]]);
  });
  it('accepts JSON wrapped in a code block', () => {
    expect(parseReaderReply(`\`\`\`json\n${goodReply}\n\`\`\``).points).toHaveLength(1);
  });
  it.each(['', 'Sure! Here is the review.', '[]', 'null', '{"points": "none"}', '{"points": [1, 2]}'])('refuses %j', (reply) => {
    expect(() => parseReaderReply(reply)).toThrow();
  });
});
