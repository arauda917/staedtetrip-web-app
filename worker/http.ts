/** Fehler mit einer Meldung, die so in der Oberfläche erscheinen darf. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export function json(data: unknown, init: { status?: number; cookie?: string } = {}): Response {
  const headers = new Headers({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  if (init.cookie) headers.append('Set-Cookie', init.cookie);
  return new Response(JSON.stringify(data), { status: init.status ?? 200, headers });
}

export async function readBody(request: Request): Promise<Record<string, unknown>> {
  const text = await request.text();
  if (text.length > 5_000) throw new HttpError(413, 'Die Eingabe ist zu lang.');
  try {
    const value: unknown = JSON.parse(text);
    if (value && typeof value === 'object' && !Array.isArray(value)) return value as Record<string, unknown>;
  } catch {
    // fällt unten in dieselbe Meldung
  }
  throw new HttpError(400, 'Die Anfrage ist ungültig.');
}
