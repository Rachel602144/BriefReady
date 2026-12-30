import { z } from 'zod';
import { clientSaysSchema } from '@/lib/brief/clientLink';
import { deleteLink, markOpened, readAnswers, saveAnswer } from '@/lib/server/clientLinkStore';
import { isDatabaseConfigured, isId } from '@/lib/server/db';
import { isAllowed, visitorOf } from '@/lib/server/rateLimit';
import { dataResponse, errorResponse, readJsonBody } from '@/lib/server/responses';

export const runtime = 'nodejs';

type Context = { params: Promise<{ id: string }> };
const NOT_FOUND = 'This link no longer works.';

async function withLinkId(context: Context, action: (id: string) => Promise<Response>): Promise<Response> {
  const { id } = await context.params;
  if (!isDatabaseConfigured() || !isId(id)) return errorResponse(404, NOT_FOUND);
  try {
    return await action(id);
  } catch (error) {
    console.error('[links] request failed:', error instanceof Error ? error.message : 'unknown error');
    return errorResponse(503, 'The answers could not be reached. Try again in a minute.');
  }
}

/** The freelancer's page looks here for new answers. */
export function GET(_request: Request, context: Context) {
  return withLinkId(context, async (id) => {
    const answers = await readAnswers(id);
    return answers ? dataResponse(answers) : errorResponse(404, NOT_FOUND);
  });
}

/** The client's page sends one answer at a time. */
export function PUT(request: Request, context: Context) {
  return withLinkId(context, async (id) => {
    if (!(await isAllowed(visitorOf(request), 'answer', 300, 10 * 60 * 1000))) return errorResponse(429, 'That was a lot of answers in a short time. Try again in a few minutes.');
    const body = clientSaysSchema.safeParse(await readJsonBody(request, 5_000));
    if (!body.success) return errorResponse(400, 'This answer could not be read, so it was not saved.');
    const isSaved = 'hasOpened' in body.data ? await markOpened(id) : await saveAnswer(id, body.data.questionId, body.data.text);
    return isSaved ? dataResponse({ saved: true }) : errorResponse(404, NOT_FOUND);
  });
}

export function DELETE(request: Request, context: Context) {
  return withLinkId(context, async (id) => {
    const body = z.object({ ownerKey: z.string().max(64) }).safeParse(await readJsonBody(request, 1_000));
    return body.success && (await deleteLink(id, body.data.ownerKey)) ? dataResponse({ deleted: true }) : errorResponse(404, NOT_FOUND);
  });
}
