import { isAiConfigured } from '@/lib/ai/readWithAi';
import { isDatabaseConfigured, pingDatabase } from '@/lib/server/briefStore';
import { dataResponse } from '@/lib/server/responses';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** A quick check after deploying: which parts of the site are connected? */
export async function GET() {
  let database = isDatabaseConfigured() ? 'connected' : 'not set up';
  if (database === 'connected') await pingDatabase().catch(() => { database = 'not reachable'; });
  return dataResponse({ site: 'running', ai: isAiConfigured() ? 'key is set' : 'not set up, built-in rules are used', database });
}
