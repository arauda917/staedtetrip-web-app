import { HttpError } from './http';

export interface Env {
  DB: D1Database;
  ADMIN_PASSWORD?: string;
  PIN_SECRET?: string;
}

const COOKIE = 'sitzung';
const DAY = 86_400_000;
const PERSON_SESSION = 180 * DAY;
const ADMIN_SESSION = DAY / 2;
const MAX_FAILS = 5;
const FIRST_LOCK = 15 * 60_000;

/** Ohne sichere Geheimnisse startet kein Login, statt mit schwachen Werten zu laufen. */
export function secrets(env: Env): { admin: string; pin: string } {
  const admin = env.ADMIN_PASSWORD ?? '';
  const pin = env.PIN_SECRET ?? '';
  if (admin.length < 12 || pin.length < 32) {
    throw new HttpError(503, 'Die App ist noch nicht fertig eingerichtet: ADMIN_PASSWORD (mindestens 12 Zeichen) und PIN_SECRET (mindestens 32 Zeichen) fehlen oder sind zu kurz.');
  }
  return { admin, pin };
}

const bytes = (text: string) => new TextEncoder().encode(text);
const hex = (buffer: ArrayBuffer | Uint8Array) =>
  [...new Uint8Array(buffer)].map((byte) => byte.toString(16).padStart(2, '0')).join('');

/**
 * Vier Ziffern lassen sich aus einem normalen Hash sofort zurückrechnen. Darum geht
 * ein Geheimnis mit ein, das nur im Worker liegt und nicht in der Datenbank.
 */
export async function hashPin(secret: string, person: string, pin: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', bytes(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, bytes(`${person}:${pin}`)));
}

export async function sameText(a: string, b: string): Promise<boolean> {
  const [x, y] = await Promise.all([a, b].map((text) => crypto.subtle.digest('SHA-256', bytes(text))));
  return crypto.subtle.timingSafeEqual(x, y);
}

const digest = async (text: string) => hex(await crypto.subtle.digest('SHA-256', bytes(text)));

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
export async function countAttempt(db: D1Database, key: string): Promise<{ left: number; lockedUntil: number }> {
  const now = Date.now();
  const row = await db
    .prepare(
      `INSERT INTO login_guard (key, fails) VALUES (?1, 1)
       ON CONFLICT (key) DO UPDATE SET
         locked_until = CASE WHEN fails + 1 >= ?3 THEN ?2 + (?4 << MIN(locks, 6)) ELSE 0 END,
         locks = locks + (fails + 1 >= ?3),
         fails = CASE WHEN fails + 1 >= ?3 THEN 0 ELSE fails + 1 END
       WHERE locked_until <= ?2
       RETURNING fails, locked_until`,
    )
    .bind(key, now, MAX_FAILS, FIRST_LOCK)
    .first<{ fails: number; locked_until: number }>();
  if (!row) {
    const lock = await db.prepare('SELECT locked_until FROM login_guard WHERE key = ?').bind(key).first<{ locked_until: number }>();
    throw new HttpError(429, lockText(lock?.locked_until ?? now));
  }
  return { left: row.locked_until > now ? 0 : MAX_FAILS - row.fails, lockedUntil: row.locked_until };
}

export const clearAttempts = (db: D1Database, key: string) => db.prepare('DELETE FROM login_guard WHERE key = ?').bind(key);

export function lockText(until: number): string {
  const minutes = Math.max(1, Math.ceil((until - Date.now()) / 60_000));
  const span = minutes === 1 ? 'einer Minute' : minutes < 120 ? `${minutes} Minuten` : `${Math.ceil(minutes / 60)} Stunden`;
  return `Zu viele Versuche. Probier es in ${span} noch einmal.`;
}

/** person = null steht für die Admin-Sitzung. */
export async function startSession(db: D1Database, request: Request, person: string | null): Promise<string> {
  const token = hex(crypto.getRandomValues(new Uint8Array(32)));
  const life = person ? PERSON_SESSION : ADMIN_SESSION;
  await db.batch([
    db.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(Date.now()),
    db.prepare('INSERT INTO sessions (token_hash, person_id, expires_at) VALUES (?, ?, ?)').bind(await digest(token), person, Date.now() + life),
  ]);
  return cookie(request, person ? COOKIE : COOKIE + '-admin', token, life / 1000);
}

export async function endSession(db: D1Database, request: Request, admin: boolean): Promise<string> {
  const name = admin ? COOKIE + '-admin' : COOKIE;
  const token = readCookie(request, name);
  if (token) await db.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await digest(token)).run();
  return cookie(request, name, '', 0);
}

export async function requirePerson(db: D1Database, request: Request): Promise<string> {
  const token = readCookie(request, COOKIE);
  const row = token
    ? await db
        .prepare('SELECT person_id FROM sessions WHERE token_hash = ? AND expires_at > ? AND person_id IS NOT NULL')
        .bind(await digest(token), Date.now())
        .first<{ person_id: string }>()
    : null;
  if (!row) throw new HttpError(401, 'Bitte melde dich an.');
  return row.person_id;
}

export async function requireAdmin(db: D1Database, request: Request): Promise<void> {
  const token = readCookie(request, COOKIE + '-admin');
  const row = token
    ? await db
        .prepare('SELECT 1 FROM sessions WHERE token_hash = ? AND expires_at > ? AND person_id IS NULL')
        .bind(await digest(token), Date.now())
        .first()
    : null;
  if (!row) throw new HttpError(401, 'Bitte melde dich als Admin an.');
}

function readCookie(request: Request, name: string): string | undefined {
  return request.headers
    .get('Cookie')
    ?.split(/;\s*/)
    .find((part) => part.startsWith(name + '='))
    ?.slice(name.length + 1);
}

function cookie(request: Request, name: string, value: string, maxAge: number): string {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return `${name}=${value}; Path=/api; Max-Age=${maxAge}; HttpOnly; SameSite=Strict${secure}`;
}
