/** Fehler mit einer Meldung, die so in der Oberfläche erscheinen darf. */
export class HttpError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/**
 * Die Oberfläche liegt auf einer anderen Adresse (GitHub Pages). Jede Seite darf anfragen,
 * weil nur der Schlüssel im Kopf der Anfrage zählt und nie ein Cookie mitgeschickt wird.
 */
const HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'content-type, x-sitzung',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE',
  'Access-Control-Max-Age': '86400',
  'Cache-Control': 'no-store',
};

export const preflight = () => new Response(null, { status: 204, headers: HEADERS });

export const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { ...HEADERS, 'Content-Type': 'application/json; charset=utf-8' } });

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
