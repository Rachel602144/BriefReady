import { newLinkSchema } from '@/lib/brief/clientLink';
import { createLink } from '@/lib/server/clientLinkStore';
import { isDatabaseConfigured } from '@/lib/server/db';
import { isAllowed, visitorOf } from '@/lib/server/rateLimit';
import { dataResponse, errorResponse, readJsonBody } from '@/lib/server/responses';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  if (!isDatabaseConfigured()) return errorResponse(503, 'Links are not set up on this site. Copy the questions as a message instead.');
  if (!(await isAllowed(visitorOf(request), 'link', 20, 10 * 60 * 1000))) return errorResponse(429, 'You made many links in a short time. Try again in a few minutes.');
  const body = newLinkSchema.safeParse(await readJsonBody(request, 200_000));
  if (!body.success) return errorResponse(400, 'These questions could not be read, so no link was made.');
  try {
    return dataResponse(await createLink(body.data.request, body.data.questions), 201);
  } catch (error) {
    console.error('[links] making a link failed:', error instanceof Error ? error.message : 'unknown error');
    return errorResponse(503, 'The link could not be made right now. Try again in a minute, or copy the questions as a message.');
  }
}
