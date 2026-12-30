import { z } from 'zod';
import { changesSchema } from '@/lib/brief/changes';
import { evidenceHolds, reviewSchema } from '@/lib/review/reviewSchema';
import { createBrief, isDatabaseConfigured } from '@/lib/server/briefStore';
import { isAllowed, visitorOf } from '@/lib/server/rateLimit';
import { dataResponse, errorResponse, readJsonBody } from '@/lib/server/responses';

export const runtime = 'nodejs';

const LARGEST_BODY = 400_000;
const bodySchema = z.object({ review: reviewSchema, changes: changesSchema });

export async function POST(request: Request) {
  if (!isDatabaseConfigured()) return errorResponse(503, 'Saving is not set up on this site. Your brief is still in this browser.');
  if (!(await isAllowed(visitorOf(request), 'save', 20, 10 * 60 * 1000))) return errorResponse(429, 'You saved many briefs in a short time. Try again in a few minutes.');
  const body = bodySchema.safeParse(await readJsonBody(request, LARGEST_BODY));
  if (!body.success) return errorResponse(400, 'This brief could not be read, so it was not saved.');
  if (!evidenceHolds(body.data.review)) return errorResponse(400, 'A Confirmed point does not match the client’s message, so the brief was not saved.');
  try {
    return dataResponse({ id: await createBrief(body.data.review, body.data.changes) }, 201);
  } catch (error) {
    console.error('[briefs] save failed:', error instanceof Error ? error.message : 'unknown error');
    return errorResponse(503, 'The brief could not be saved right now. It is still in this browser, so try again in a minute.');
  }
}
