/**
 * A small limit per visitor, kept in memory. On a serverless host each running copy counts separately,
 * so this slows down abuse but is not a hard wall. Google's own quota is the final limit.
 */
const visits = new Map<string, number[]>();
const LARGEST_TABLE = 5_000;

export function isAllowed(visitor: string, action: string, limit: number, windowMs: number, now = Date.now()): boolean {
  const key = `${action}:${visitor}`;
  const recent = (visits.get(key) ?? []).filter((time) => now - time < windowMs);
  if (recent.length >= limit) {
    visits.set(key, recent);
    return false;
  }
  recent.push(now);
  visits.set(key, recent);
  if (visits.size > LARGEST_TABLE) {
    for (const [oldKey, times] of visits) if (times.every((time) => now - time >= windowMs)) visits.delete(oldKey);
  }
  return true;
}

export function visitorOf(request: Request): string {
  return request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || request.headers.get('x-real-ip') || 'unknown';
}
