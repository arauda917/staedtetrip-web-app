import type { AdminPerson } from '../_shared/api.ts';
import { PEOPLE } from '../_shared/trip.ts';
import { clearAttempts, countAttempt, endSession, type Env, hashPin, lockText, randomPin, requireAdmin, requirePerson, sameText, secrets, startSession } from './auth.ts';
import { type Db, first } from './db.ts';
import { HttpError, json, preflight, readBody } from './http.ts';
import { addIdea, loadState, proposeCity, removeIdea, voteCity, voteDate, voteInterest, withdrawCity } from './trip.ts';

export async function handle(request: Request, env: Env): Promise<Response> {
  if (request.method === 'OPTIONS') return preflight();
  try {
    secrets(env);
    return await route(request, env, `${request.method} ${new URL(request.url).pathname}`);
  } catch (error) {
    if (error instanceof HttpError) return json({ error: error.message }, error.status);
    console.error(error);
    return json({ error: 'Da ist etwas schiefgelaufen. Probier es gleich noch einmal.' }, 500);
  }
}

async function route(request: Request, env: Env, path: string): Promise<Response> {
  const { db } = env;
  if (path === 'POST /api/login') return login(request, env);
  if (path === 'POST /api/logout' || path === 'POST /api/admin/logout') {
    await endSession(db, request);
    return json({});
  }
  if (path.includes(' /api/admin/')) return admin(request, env, path);

  const me = await requirePerson(db, request);
  const idea = /^DELETE \/api\/ideas\/(\d{1,9})$/.exec(path);
  if (idea) await removeIdea(db, me, Number(idea[1]));
  else if (path === 'DELETE /api/cities') await withdrawCity(db, me);
  else if (path === 'POST /api/cities') await proposeCity(env, me, await readBody(request));
  else if (path === 'PUT /api/city-votes') await voteCity(db, me, await readBody(request));
  else if (path === 'PUT /api/dates') await voteDate(db, me, await readBody(request));
  else if (path === 'PUT /api/interests') await voteInterest(db, me, await readBody(request));
  else if (path === 'POST /api/ideas') await addIdea(env, me, await readBody(request));
  else if (path !== 'GET /api/state') throw new HttpError(404, 'Diese Adresse gibt es nicht.');
  // Jede Änderung antwortet mit dem neuen Stand, damit die Auswertung sofort stimmt.
  return json(await loadState(db, me));
}

async function login(request: Request, env: Env): Promise<Response> {
  const { db } = env;
  const { person, pin } = await readBody(request);
  if (!PEOPLE.some((p) => p.id === person) || typeof pin !== 'string' || !/^\d{4}$/.test(pin)) throw new HttpError(400, 'Gib deine vierstellige PIN ein.');
  const id = person as string;
  const row = await first<{ pin_hash: string | null }>(db, 'SELECT pin_hash FROM trip.people WHERE id = $1', [id]);
  if (!row?.pin_hash) throw new HttpError(403, 'Für dich gibt es noch keine PIN. Frag Andy R.');
  const key = `person:${id}`;
  const attempt = await countAttempt(db, key);
  if (!(await sameText(await hashPin(secrets(env).pin, id, pin), row.pin_hash))) throw wrong('Die PIN stimmt nicht.', attempt);
  await clearAttempts(db, key);
  return json({ token: await startSession(db, id), data: await loadState(db, id) });
}

async function admin(request: Request, env: Env, path: string): Promise<Response> {
  const { db } = env;
  if (path === 'POST /api/admin/login') {
    const { password } = await readBody(request);
    // Je Internetanschluss gezählt, damit ein Fremder Andy nicht so leicht aussperrt. Weil sich
    // diese Angabe fälschen lassen könnte, gibt es zusätzlich eine höhere Grenze für alle zusammen.
    const key = `admin:${request.headers.get('X-Forwarded-For')?.split(',')[0].trim().slice(0, 60) || 'lokal'}`;
    const attempt = await countAttempt(db, key);
    await countAttempt(db, 'admin', 50);
    if (typeof password !== 'string' || !(await sameText(password, secrets(env).admin))) throw wrong('Das Passwort stimmt nicht.', attempt);
    await clearAttempts(db, key, 'admin');
    return json({ token: await startSession(db, null), data: await adminPeople(db) });
  }

  await requireAdmin(db, request);
  if (path === 'GET /api/admin/people') return json(await adminPeople(db));
  if (path !== 'POST /api/admin/pin' && path !== 'POST /api/admin/unlock') throw new HttpError(404, 'Diese Adresse gibt es nicht.');

  const { person } = await readBody(request);
  if (!PEOPLE.some((p) => p.id === person)) throw new HttpError(400, 'Diese Person gibt es nicht.');
  const id = person as string;
  if (path === 'POST /api/admin/unlock') {
    await clearAttempts(db, `person:${id}`);
    return json({ people: await adminPeople(db) });
  }
  const pin = randomPin();
  const hash = await hashPin(secrets(env).pin, id, pin);
  await db.transaction(async (tx) => {
    await tx.query('UPDATE trip.people SET pin_hash = $1 WHERE id = $2', [hash, id]);
    // Eine neue PIN meldet alle Geräte dieser Person ab und hebt eine Sperre auf.
    await tx.query('DELETE FROM trip.sessions WHERE person_id = $1', [id]);
    await clearAttempts(tx, `person:${id}`);
  });
  return json({ pin, people: await adminPeople(db) });
}

async function adminPeople(db: Db): Promise<AdminPerson[]> {
  const rows = await db.query<{ id: string; has_pin: boolean; until: number }>(
    `SELECT p.id, p.pin_hash IS NOT NULL AS has_pin, COALESCE(g.locked_until, 0)::float8 AS until
     FROM trip.people p LEFT JOIN trip.login_guard g ON g.key = 'person:' || p.id`,
  );
  return PEOPLE.map(({ id, name }) => {
    const row = rows.find((r) => r.id === id);
    return { id, name, hasPin: !!row?.has_pin, lockedUntil: row && row.until > Date.now() ? row.until : 0 };
  });
}

function wrong(text: string, attempt: { left: number; lockedUntil: number }): HttpError {
  if (attempt.left < 1) return new HttpError(429, lockText(attempt.lockedUntil));
  return new HttpError(401, `${text} Du hast noch ${attempt.left} ${attempt.left === 1 ? 'Versuch' : 'Versuche'}.`);
}
