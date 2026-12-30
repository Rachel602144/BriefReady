import { z } from 'zod';
import { readWithAi } from '@/lib/ai/readWithAi';
import { MAX_REQUEST_LENGTH, reviewRequest } from '@/lib/review/reviewRequest';
import { isAllowed, visitorOf } from '@/lib/server/rateLimit';
import { dataResponse, errorResponse, readJsonBody } from '@/lib/server/responses';

export const runtime = 'nodejs';
export const maxDuration = 60;

const bodySchema = z.object({ message: z.string(), useAi: z.boolean().default(true) });
const AI_REVIEWS_PER_WINDOW = 12;
const REVIEWS_PER_WINDOW = 60;
const WINDOW_MS = 10 * 60 * 1000;

export async function POST(request: Request) {
  const body = bodySchema.safeParse(await readJsonBody(request, MAX_REQUEST_LENGTH * 6));
  if (!body.success) return errorResponse(400, 'Send the client’s message as text.');

  const message = body.data.message.replace(/\r\n?/g, '\n').trim();
  if (!message) return errorResponse(400, 'Paste the client’s message first.');
  if (message.length > MAX_REQUEST_LENGTH) {
    return errorResponse(413, `This message has ${message.length.toLocaleString('en-IN')} characters. The limit is ${MAX_REQUEST_LENGTH.toLocaleString('en-IN')}. Paste the part that describes the project.`);
  }

  const visitor = visitorOf(request);
  if (!(await isAllowed(visitor, 'review', REVIEWS_PER_WINDOW, WINDOW_MS))) return errorResponse(429, 'That is a lot of reviews in a short time. Try again in a few minutes.');

  if (!body.data.useAi) return dataResponse(reviewRequest(message, null));
  if (!(await isAllowed(visitor, 'ai', AI_REVIEWS_PER_WINDOW, WINDOW_MS))) {
    return dataResponse(reviewRequest(message, null, 'You have used the AI many times in a few minutes.'));
  }
  const { reading, reason } = await readWithAi(message);
  return dataResponse(reviewRequest(message, reading, reason));
}
