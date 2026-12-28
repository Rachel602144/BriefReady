import { NextResponse } from 'next/server';

export function errorResponse(status: number, message: string) {
  return NextResponse.json({ error: message }, { status, headers: { 'Cache-Control': 'no-store' } });
}

export function dataResponse(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}

/** Reads a JSON body without trusting its size or shape. Returns null if it cannot be read. */
export async function readJsonBody(request: Request, largestSize: number): Promise<unknown | null> {
  const declaredSize = Number(request.headers.get('content-length') ?? 0);
  if (declaredSize > largestSize) return null;
  const text = await request.text().catch(() => '');
  if (!text || text.length > largestSize) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}
