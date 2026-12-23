import type { AdminPerson } from '../shared/api';
import { PEOPLE } from '../shared/trip';
import { clearAttempts, countAttempt, endSession, type Env, hashPin, lockText, randomPin, requireAdmin, requirePerson, sameText, secrets, startSession } from './auth';
import { HttpError, json, readBody } from './http';
import { ensureSchema } from './schema';
import { addIdea, loadState, proposeCity, removeIdea, voteCity, voteDate, voteInterest, withdrawCity } from './trip';

export default {
  async fetch(request, env): Promise<Response> {
    try {
      const url = new URL(request.url);
      // Zusätzlich zum SameSite-Cookie: Schreibzugriffe nur von der eigenen Seite.
      const origin = request.headers.get('Origin');
      if (request.method !== 'GET' && origin && origin !== url.origin) throw new HttpError(403, 'Diese Anfrage ist nicht erlaubt.');
      secrets(env);
      await ensureSchema(env.DB);
      return await route(request, env, `${request.method} ${url.pathname}`);
    } catch (error) {
      if (error instanceof HttpError) return json({ error: error.message }, { status: error.status });
      console.error(error);
      return json({ error: 'Da ist etwas schiefgelaufen. Probier es gleich noch einmal.' }, { status: 500 });
    }
  },
} satisfies ExportedHandler<Env>;

async function route(request: Request, env: Env, path: string): Promise<Response> {
  const db = env.DB;
  if (path === 'POST /api/login') return login(request, env);
  if (path === 'POST /api/logout') return json({}, { cookie: await endSession(db, request, false) });
  if (path.includes(' /api/admin/')) return admin(request, env, path);

  const me = await requirePerson(db, request);
  const idea = /^DELETE \/api\/ideas\/(\d+)$/.exec(path);
  if (idea) await removeIdea(db, me, Number(idea[1]));
  else if (path === 'DELETE /api/cities') await withdrawCity(db, me);
  else if (path === 'POST /api/cities') await proposeCity(db, me, await readBody(request));
  else if (path === 'PUT /api/city-votes') await voteCity(db, me, await readBody(request));
  else if (path === 'PUT /api/dates') await voteDate(db, me, await readBody(request));
  else if (path === 'PUT /api/interests') await voteInterest(db, me, await readBody(request));
  else if (path === 'POST /api/ideas') await addIdea(db, me, await readBody(request));
  else if (path !== 'GET /api/state') throw new HttpError(404, 'Diese Adresse gibt es nicht.');
  // Jede Änderung antwortet mit dem neuen Stand, damit die Auswertung sofort stimmt.
  return json(await loadState(db, me));
}

async function login(request: Request, env: Env): Promise<Response> {
  const { person, pin } = await readBody(request);
  if (!PEOPLE.some((p) => p.id === person) || typeof pin !== 'string' || !/^\d{4}$/.test(pin)) throw new HttpError(400, 'Gib deine vierstellige PIN ein.');
  const id = person as string;
  const row = await env.DB.prepare('SELECT pin_hash FROM people WHERE id = ?').bind(id).first<{ pin_hash: string | null }>();
  if (!row?.pin_hash) throw new HttpError(403, 'Für dich gibt es noch keine PIN. Frag Andy R.');
  const key = `person:${id}`;
  const attempt = await countAttempt(env.DB, key);
  if (!(await sameText(await hashPin(secrets(env).pin, id, pin), row.pin_hash))) throw wrong('Die PIN stimmt nicht.', attempt);
  await clearAttempts(env.DB, key).run();
  return json(await loadState(env.DB, id), { cookie: await startSession(env.DB, request, id) });
}

async function admin(request: Request, env: Env, path: string): Promise<Response> {
  const db = env.DB;
  if (path === 'POST /api/admin/login') {
    const { password } = await readBody(request);
    // Je Internetanschluss gezählt, damit Fremde Andy nicht aussperren können.
    const key = `admin:${request.headers.get('CF-Connecting-IP') ?? 'lokal'}`;
    const attempt = await countAttempt(db, key);
    if (typeof password !== 'string' || !(await sameText(password, secrets(env).admin))) throw wrong('Das Passwort stimmt nicht.', attempt);
    await clearAttempts(db, key).run();
    return json(await adminPeople(db), { cookie: await startSession(db, request, null) });
  }
  if (path === 'POST /api/admin/logout') return json({}, { cookie: await endSession(db, request, true) });

  await requireAdmin(db, request);
  if (path === 'GET /api/admin/people') return json(await adminPeople(db));
  if (path !== 'POST /api/admin/pin' && path !== 'POST /api/admin/unlock') throw new HttpError(404, 'Diese Adresse gibt es nicht.');

  const { person } = await readBody(request);
  if (!PEOPLE.some((p) => p.id === person)) throw new HttpError(400, 'Diese Person gibt es nicht.');
  const id = person as string;
  if (path === 'POST /api/admin/unlock') {
    await clearAttempts(db, `person:${id}`).run();
    return json({ people: await adminPeople(db) });
  }
  const pin = randomPin();
  await db.batch([
    db.prepare('UPDATE people SET pin_hash = ? WHERE id = ?').bind(await hashPin(secrets(env).pin, id, pin), id),
    // Eine neue PIN meldet alle Geräte dieser Person ab und hebt eine Sperre auf.
    db.prepare('DELETE FROM sessions WHERE person_id = ?').bind(id),
    clearAttempts(db, `person:${id}`),
  ]);
  return json({ pin, people: await adminPeople(db) });
}

async function adminPeople(db: D1Database): Promise<AdminPerson[]> {
  const { results } = await db
    .prepare(
      `SELECT p.id, p.pin_hash IS NOT NULL AS hasPin, COALESCE(g.locked_until, 0) AS lockedUntil
       FROM people p LEFT JOIN login_guard g ON g.key = 'person:' || p.id`,
    )
    .all<{ id: string; hasPin: number; lockedUntil: number }>();
  return PEOPLE.map(({ id, name }) => {
    const row = results.find((r) => r.id === id);
    return { id, name, hasPin: !!row?.hasPin, lockedUntil: row && row.lockedUntil > Date.now() ? row.lockedUntil : 0 };
  });
}

function wrong(text: string, attempt: { left: number; lockedUntil: number }): HttpError {
  if (attempt.left < 1) return new HttpError(429, lockText(attempt.lockedUntil));
  return new HttpError(401, `${text} Du hast noch ${attempt.left} ${attempt.left === 1 ? 'Versuch' : 'Versuche'}.`);
}
