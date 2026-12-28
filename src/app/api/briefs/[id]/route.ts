import { changesSchema } from '@/lib/brief/changes';
import { deleteBrief, isBriefId, isDatabaseConfigured, readBrief, updateChanges } from '@/lib/server/briefStore';
import { dataResponse, errorResponse, readJsonBody } from '@/lib/server/responses';

export const runtime = 'nodejs';

type Context = { params: Promise<{ id: string }> };
const NOT_FOUND = 'There is no brief at this link. It may have been deleted.';

async function withBriefId(context: Context, action: (id: string) => Promise<Response>): Promise<Response> {
  const { id } = await context.params;
  if (!isDatabaseConfigured() || !isBriefId(id)) return errorResponse(404, NOT_FOUND);
  try {
    return await action(id);
  } catch (error) {
    console.error('[briefs] request failed:', error instanceof Error ? error.message : 'unknown error');
    return errorResponse(503, 'The saved brief could not be reached. Try again in a minute.');
  }
}

export function GET(_request: Request, context: Context) {
  return withBriefId(context, async (id) => {
    const brief = await readBrief(id);
    return brief ? dataResponse(brief) : errorResponse(404, NOT_FOUND);
  });
}

export function PUT(request: Request, context: Context) {
  return withBriefId(context, async (id) => {
    const changes = changesSchema.safeParse(await readJsonBody(request, 200_000));
    if (!changes.success) return errorResponse(400, 'These changes could not be read, so they were not saved.');
    return (await updateChanges(id, changes.data)) ? dataResponse({ saved: true }) : errorResponse(404, NOT_FOUND);
  });
}

export function DELETE(_request: Request, context: Context) {
  return withBriefId(context, async (id) => ((await deleteBrief(id)) ? dataResponse({ deleted: true }) : errorResponse(404, NOT_FOUND)));
}
