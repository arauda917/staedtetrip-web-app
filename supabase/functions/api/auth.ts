import { type Database, type Db, first } from './db.ts';
import { HttpError } from './http.ts';

export interface Env {
  db: Database;
  adminPassword?: string;
  pinSecret?: string;
  /** Für Vorschaubilder; in Tests ersetzt. */
  fetch?: typeof fetch;
}

const DAY = 86_400_000;
const PERSON_SESSION = 180 * DAY;
const ADMIN_SESSION = DAY / 2;
const MAX_FAILS = 5;
const FIRST_LOCK = 15 * 60_000;

/** Ohne sichere Geheimnisse startet kein Login, statt mit schwachen Werten zu laufen. */
export function secrets(env: Env): { admin: string; pin: string } {
  const admin = env.adminPassword ?? '';
  const pin = env.pinSecret ?? '';
  if (admin.length < 12 || pin.length < 32) {
    throw new HttpError(503, 'Die App ist noch nicht fertig eingerichtet: ADMIN_PASSWORD (mindestens 12 Zeichen) und PIN_SECRET (mindestens 32 Zeichen) fehlen oder sind zu kurz.');
  }
  return { admin, pin };
}

const bytes = (text: string) => new TextEncoder().encode(text);
const hex = (buffer: ArrayBuffer | Uint8Array) =>
  [...new Uint8Array(buffer)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
const digest = async (text: string) => hex(await crypto.subtle.digest('SHA-256', bytes(text)));

/**
 * Vier Ziffern lassen sich aus einem normalen Hash sofort zurückrechnen. Darum geht
 * ein Geheimnis mit ein, das nur die Edge Function kennt und nicht in der Datenbank steht.
 */
export async function hashPin(secret: string, person: string, pin: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', bytes(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, bytes(`${person}:${pin}`)));
}

/** Vergleicht Hashes immer vollständig, damit die Dauer nichts über den Inhalt verrät. */
export async function sameText(a: string, b: string): Promise<boolean> {
  const [x, y] = await Promise.all([digest(a), digest(b)]);
  let difference = 0;
  for (let i = 0; i < x.length; i++) difference |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return difference === 0;
}

export function randomPin(): string {
  for (;;) {
    const value = crypto.getRandomValues(new Uint16Array(1))[0];
    if (value >= 60_000) continue; // sonst wären kleine Zahlen etwas häufiger
    const pin = String(value % 10_000).padStart(4, '0');
    if (!/^(\d)\1{3}$/.test(pin) && pin !== '1234' && pin !== '4321') return pin;
  }
}

/**
 * Zählt den Versuch, bevor geprüft wird. So hilft es nicht, viele Anfragen
 * gleichzeitig zu schicken. Jede weitere Sperre dauert doppelt so lang, höchstens 16 Stunden.
 */
export async function countAttempt(db: Db, key: string, max = MAX_FAILS): Promise<{ left: number; lockedUntil: number }> {
  const now = Date.now();
  const row = await first<{ fails: number; until: number }>(
    db,
    `INSERT INTO trip.login_guard AS g (key, fails) VALUES ($1, 1)
     ON CONFLICT (key) DO UPDATE SET
       locked_until = CASE WHEN g.fails + 1 >= $3::int THEN $2::bigint + ($4::bigint << LEAST(g.locks, 6)) ELSE 0 END,
       locks = g.locks + (g.fails + 1 >= $3::int)::int,
       fails = CASE WHEN g.fails + 1 >= $3::int THEN 0 ELSE g.fails + 1 END
     WHERE g.locked_until <= $2::bigint
     RETURNING fails, locked_until::float8 AS until`,
    [key, now, max, FIRST_LOCK],
  );
  if (!row) {
    const lock = await first<{ until: number }>(db, 'SELECT locked_until::float8 AS until FROM trip.login_guard WHERE key = $1', [key]);
    throw new HttpError(429, lockText(lock?.until ?? now));
  }
  return { left: row.until > now ? 0 : max - row.fails, lockedUntil: row.until };
}

export const clearAttempts = (db: Db, ...keys: string[]) => db.query('DELETE FROM trip.login_guard WHERE key = ANY($1::text[])', [keys]);

export function lockText(until: number): string {
  const minutes = Math.max(1, Math.ceil((until - Date.now()) / 60_000));
  const span = minutes === 1 ? 'einer Minute' : minutes < 120 ? `${minutes} Minuten` : `${Math.ceil(minutes / 60)} Stunden`;
  return `Zu viele Versuche. Probier es in ${span} noch einmal.`;
}

/** person = null steht für die Admin-Sitzung. In der Datenbank steht nur der Hash des Schlüssels. */
export async function startSession(db: Db, person: string | null): Promise<string> {
  const token = hex(crypto.getRandomValues(new Uint8Array(32)));
  await db.query('DELETE FROM trip.sessions WHERE expires_at < $1', [Date.now()]);
  await db.query('INSERT INTO trip.sessions (token_hash, person_id, expires_at) VALUES ($1, $2, $3)', [
    await digest(token),
    person,
    Date.now() + (person ? PERSON_SESSION : ADMIN_SESSION),
  ]);
  return token;
}

const tokenOf = (request: Request) => request.headers.get('X-Sitzung') ?? '';

export async function endSession(db: Db, request: Request): Promise<void> {
  await db.query('DELETE FROM trip.sessions WHERE token_hash = $1', [await digest(tokenOf(request))]);
}

async function session(db: Db, request: Request) {
  const token = tokenOf(request);
  if (!token) return undefined;
  return first<{ person: string | null }>(db, 'SELECT person_id AS person FROM trip.sessions WHERE token_hash = $1 AND expires_at > $2', [
    await digest(token),
    Date.now(),
  ]);
}

export async function requirePerson(db: Db, request: Request): Promise<string> {
  const person = (await session(db, request))?.person;
  if (!person) throw new HttpError(401, 'Bitte melde dich an.');
  return person;
}

export async function requireAdmin(db: Db, request: Request): Promise<void> {
  if ((await session(db, request))?.person !== null) throw new HttpError(401, 'Bitte melde dich als Admin an.');
}
